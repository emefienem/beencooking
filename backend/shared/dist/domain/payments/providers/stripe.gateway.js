"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StripePaymentGateway = void 0;
const prisma_1 = require("../../../generated/prisma");
// Failures where trying a different provider is very unlikely to help —
// the problem is the card itself, not the rail it went through.
const NON_RETRYABLE_FAILURE_CODES = new Set([
    "insufficient_funds",
    "card_declined",
    "invalid_card",
    "expired_card",
    "fraud_suspected",
]);
class StripePaymentGateway {
    constructor(stripeService) {
        this.stripeService = stripeService;
        this.provider = prisma_1.PaymentProvider.STRIPE;
        this.supportsPayouts = true;
    }
    async chargeCard(params) {
        if (!params.stripePaymentMethodId) {
            throw new Error("stripePaymentMethodId is required for Stripe charges");
        }
        const result = await this.stripeService.createAndConfirmPaymentIntent({
            amount: params.amount,
            currency: params.currency,
            paymentMethodId: params.stripePaymentMethodId,
            internalPaymentIntentId: params.internalPaymentIntentId,
            merchantId: params.merchantId,
            returnUrl: params.returnUrl,
            offSession: params.offSession,
        });
        return {
            success: result.success,
            status: result.status,
            provider: this.provider,
            providerPaymentId: result.stripePaymentIntentId,
            clientSecret: result.clientSecret,
            chargeId: result.chargeId,
            failureCode: result.failureCode,
            failureReason: result.failureReason,
            retryableWithOtherProvider: result.failureCode
                ? !NON_RETRYABLE_FAILURE_CODES.has(result.failureCode)
                : false,
        };
    }
    async refund(params) {
        const result = await this.stripeService.createRefund({
            chargeId: params.providerChargeId,
            amount: params.amount,
            currency: params.currency,
            idempotencyKey: params.idempotencyKey,
            reason: params.reason,
        });
        return {
            success: result.success,
            status: result.status,
            provider: this.provider,
            providerRefundId: result.stripeRefundId,
            failureReason: result.failureReason,
        };
    }
    async retrieveRefund(params) {
        const result = await this.stripeService.retrieveRefund(params.providerRefundId);
        return {
            success: result.success,
            status: result.status,
            provider: this.provider,
            providerRefundId: result.stripeRefundId,
            failureReason: result.failureReason,
        };
    }
    async cancelPendingCharge(params) {
        try {
            const pi = await this.stripeService.cancelPaymentIntent(params.providerPaymentId, "requested_by_customer");
            return {
                success: pi.status === "canceled",
                status: pi.status === "canceled" ? "canceled" : "failed",
                provider: this.provider,
                failureReason: pi.status !== "canceled"
                    ? `Stripe PaymentIntent status is ${pi.status}, not canceled`
                    : undefined,
            };
        }
        catch (err) {
            return {
                success: false,
                status: "failed",
                provider: this.provider,
                failureReason: err.message,
            };
        }
    }
}
exports.StripePaymentGateway = StripePaymentGateway;
