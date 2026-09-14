"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StripeService = void 0;
const stripe_1 = __importDefault(require("stripe"));
const logger_1 = require("../../logger/logger");
const index_types_1 = require("../../types/index.types");
class StripeService {
    constructor(secretKey) {
        if (!secretKey)
            throw new Error("STRIPE_SECRET_KEY is not configured");
        this.stripe = new stripe_1.default(secretKey);
    }
    /** Stripe wants the smallest currency unit. EUR is 2-decimal — fine for the
     *  current EUR-only live scope. Revisit if a zero-decimal currency (JPY etc.)
     *  is ever added to Currency enum. */
    toMinorUnits(amount) {
        return Math.round(amount * 100);
    }
    async createAndConfirmPaymentIntent(params) {
        try {
            const pi = await this.stripe.paymentIntents.create({
                amount: this.toMinorUnits(params.amount),
                currency: params.currency.toLowerCase(),
                payment_method: params.paymentMethodId,
                confirm: true,
                confirmation_method: "automatic",
                off_session: params.offSession,
                return_url: params.returnUrl,
                metadata: {
                    ebinumPaymentIntentId: params.internalPaymentIntentId,
                    merchantId: params.merchantId,
                },
            }, { idempotencyKey: params.internalPaymentIntentId });
            return this.mapPaymentIntent(pi);
        }
        catch (err) {
            logger_1.Logger.error("Stripe confirm failed", {
                error: err.message,
                type: err.type,
                code: err.code,
            });
            if (err.code === "authentication_required") {
                return {
                    success: false,
                    status: "failed",
                    stripePaymentIntentId: err.payment_intent?.id ?? "",
                    failureCode: index_types_1.PaymentFailureCode.FRAUD_SUSPECTED,
                    failureReason: "Card requires authentication — cannot complete unattended.",
                };
            }
            if (err.type === "StripeCardError") {
                return {
                    success: false,
                    status: "failed",
                    stripePaymentIntentId: err.payment_intent?.id ?? "",
                    failureCode: this.mapDeclineCode(err.code, err.decline_code),
                    failureReason: err.message,
                };
            }
            throw err; // network/config errors — let the caller's catch handle it
        }
    }
    async retrievePaymentIntent(stripePaymentIntentId) {
        const pi = await this.stripe.paymentIntents.retrieve(stripePaymentIntentId);
        return this.mapPaymentIntent(pi);
    }
    async cancelPaymentIntent(stripePaymentIntentId, reason = "requested_by_customer") {
        return this.stripe.paymentIntents.cancel(stripePaymentIntentId, {
            cancellation_reason: reason,
        });
    }
    async createRefund(params) {
        try {
            const refund = await this.stripe.refunds.create({
                charge: params.chargeId,
                amount: this.toMinorUnits(params.amount),
                reason: this.mapRefundReason(params.reason),
            }, { idempotencyKey: params.idempotencyKey });
            return this.mapRefund(refund);
        }
        catch (err) {
            logger_1.Logger.error("Stripe refund failed", {
                error: err.message,
                type: err.type,
                code: err.code,
            });
            return {
                success: false,
                status: "failed",
                stripeRefundId: "",
                failureReason: err.message,
            };
        }
    }
    async retrieveRefund(stripeRefundId) {
        const refund = await this.stripe.refunds.retrieve(stripeRefundId);
        return this.mapRefund(refund);
    }
    async retrieveDispute(stripeDisputeId) {
        return this.stripe.disputes.retrieve(stripeDisputeId);
    }
    constructWebhookEvent(rawBody, signature, webhookSecret) {
        return this.stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    }
    mapPaymentIntent(pi) {
        if (pi.status === "succeeded") {
            const charge = pi.latest_charge;
            return {
                success: true,
                status: "succeeded",
                stripePaymentIntentId: pi.id,
                chargeId: typeof charge === "string" ? charge : charge?.id,
            };
        }
        if (pi.status === "requires_action" ||
            pi.status === "requires_confirmation") {
            return {
                success: false,
                status: "requires_action",
                stripePaymentIntentId: pi.id,
                clientSecret: pi.client_secret ?? undefined,
            };
        }
        return {
            success: false,
            status: "failed",
            stripePaymentIntentId: pi.id,
            failureCode: index_types_1.PaymentFailureCode.GATEWAY_ERROR,
            failureReason: pi.last_payment_error?.message ?? "Payment failed",
        };
    }
    mapRefund(refund) {
        const success = refund.status === "succeeded";
        const status = refund.status === "succeeded"
            ? "succeeded"
            : refund.status === "failed"
                ? "failed"
                : "pending"; // "pending" or "requires_action"
        return {
            success,
            status,
            stripeRefundId: refund.id,
            failureReason: refund.failure_reason ?? undefined,
        };
    }
    /** Stripe only accepts a fixed set of reason values — anything else must be
     *  omitted rather than sent as free text, or the API call fails outright. */
    mapRefundReason(reason) {
        const allowed = [
            "duplicate",
            "fraudulent",
            "requested_by_customer",
        ];
        return allowed.includes(reason)
            ? reason
            : undefined;
    }
    mapDeclineCode(code, declineCode) {
        if (declineCode === "insufficient_funds")
            return index_types_1.PaymentFailureCode.INSUFFICIENT_FUNDS;
        if (declineCode === "expired_card")
            return index_types_1.PaymentFailureCode.EXPIRED_CARD;
        if (code === "card_declined")
            return index_types_1.PaymentFailureCode.CARD_DECLINED;
        if (code === "incorrect_number" || code === "invalid_number")
            return index_types_1.PaymentFailureCode.INVALID_CARD;
        if (declineCode === "fraudulent" || declineCode === "stolen_card")
            return index_types_1.PaymentFailureCode.FRAUD_SUSPECTED;
        return index_types_1.PaymentFailureCode.GATEWAY_ERROR;
    }
    async retrieveConnectedAccountPayout(connectedAccountId, payoutId) {
        return this.stripe.payouts.retrieve(payoutId, {}, {
            stripeAccount: connectedAccountId,
        });
    }
    async lookupTransferByIdempotencyKey(idempotencyKey) {
        const transfers = await this.stripe.transfers.list({ limit: 20 });
        return (transfers.data.find((t) => t.metadata?.internalPayoutId ===
            idempotencyKey.replace("transfer:", "")) ?? null);
    }
    async lookupPayoutByIdempotencyKey(connectedAccountId, idempotencyKey) {
        const payouts = await this.stripe.payouts.list({ limit: 20 }, { stripeAccount: connectedAccountId });
        return (payouts.data.find((p) => p.metadata?.internalPayoutId ===
            idempotencyKey.replace("payout:", "")) ?? null);
    }
    async createConnectedAccount(params) {
        return this.stripe.accounts.create({
            type: "express",
            country: params.country,
            email: params.email,
            capabilities: {
                transfers: { requested: true },
            },
            tos_acceptance: {
                service_agreement: "recipient",
            },
        });
    }
    async createAccountLink(params) {
        return this.stripe.accountLinks.create({
            account: params.accountId,
            type: params.type,
            refresh_url: params.refreshUrl,
            return_url: params.returnUrl,
        });
    }
    async retrieveConnectedAccount(accountId) {
        return this.stripe.accounts.retrieve(accountId);
    }
    /** Platform balance -> connected account balance. */
    async createTransfer(params) {
        try {
            const transfer = await this.stripe.transfers.create({
                amount: this.toMinorUnits(params.amount),
                currency: params.currency.toLowerCase(),
                destination: params.connectedAccountId,
                metadata: {
                    internalPayoutId: params.idempotencyKey.replace("transfer:", ""),
                },
            }, { idempotencyKey: params.idempotencyKey });
            return {
                success: true,
                status: "succeeded",
                stripeTransferId: transfer.id,
            };
        }
        catch (err) {
            logger_1.Logger.error("Stripe transfer failed", {
                error: err.message,
                type: err.type,
                code: err.code,
            });
            return {
                success: false,
                status: "failed",
                failureReason: err.message,
            };
        }
    }
    async createConnectedAccountPayout(params) {
        try {
            const payout = await this.stripe.payouts.create({
                amount: this.toMinorUnits(params.amount),
                currency: params.currency.toLowerCase(),
                metadata: {
                    internalPayoutId: params.idempotencyKey.replace("payout:", ""),
                },
            }, {
                idempotencyKey: params.idempotencyKey,
                stripeAccount: params.connectedAccountId,
            });
            return {
                success: payout.status !== "failed" && payout.status !== "canceled",
                status: payout.status,
                stripePayoutId: payout.id,
            };
        }
        catch (err) {
            logger_1.Logger.error("Stripe connected-account payout failed", {
                error: err.message,
                type: err.type,
                code: err.code,
            });
            return {
                success: false,
                status: "failed",
                stripePayoutId: "",
                failureReason: err.message,
            };
        }
    }
}
exports.StripeService = StripeService;
