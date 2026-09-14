"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdyenService = void 0;
const logger_1 = require("../../logger/logger");
const index_types_1 = require("../../types/index.types");
class AdyenService {
    constructor(apiKey, environment = "test", liveUrlPrefix) {
        this.apiKey = apiKey;
        if (!apiKey)
            throw new Error("ADYEN_API_KEY is not configured");
        this.baseUrl =
            environment === "live"
                ? `https://${liveUrlPrefix}-checkout-live.adyenpayments.com/checkout/v71`
                : "https://checkout-test.adyen.com/v71";
    }
    async request(path, body) {
        const res = await fetch(`${this.baseUrl}${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-API-Key": this.apiKey },
            body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) {
            logger_1.Logger.error("Adyen API error", { path, status: res.status, body: json });
            throw new Error(json.message || `Adyen request failed (${res.status})`);
        }
        return json;
    }
    toMinorUnits(amount) {
        return Math.round(amount * 100);
    }
    async createPayment(params) {
        try {
            const response = await this.request("/payments", {
                amount: {
                    value: this.toMinorUnits(params.amount),
                    currency: params.currency,
                },
                merchantAccount: params.merchantAccount,
                paymentMethod: params.paymentMethod,
                reference: params.reference,
                returnUrl: params.returnUrl,
                idempotencyKey: params.reference,
            });
            if (response.resultCode === "Authorised") {
                return {
                    success: true,
                    status: "succeeded",
                    pspReference: response.pspReference,
                };
            }
            if ([
                "RedirectShopper",
                "IdentifyShopper",
                "ChallengeShopper",
                "Pending",
            ].includes(response.resultCode)) {
                return {
                    success: false,
                    status: "requires_action",
                    pspReference: response.pspReference,
                    action: response.action,
                };
            }
            // refused / error / cancelled
            return {
                success: false,
                status: "failed",
                pspReference: response.pspReference ?? "",
                failureCode: this.mapRefusalReason(response.refusalReason),
                failureReason: response.refusalReason ?? "Payment was refused",
            };
        }
        catch (err) {
            logger_1.Logger.error("Adyen createPayment failed", { error: err.message });
            return {
                success: false,
                status: "failed",
                pspReference: "",
                failureCode: index_types_1.PaymentFailureCode.GATEWAY_ERROR,
                failureReason: err.message,
            };
        }
    }
    async cancelPayment(params) {
        try {
            // Adyen's /cancels endpoint accepts a request for any payment that
            // hasn't reached a final state yet and returns an async
            // acknowledgment (status "received") — actual cancellation is
            // confirmed later via a CANCELLATION webhook notification, same
            // async shape as refunds. There is currently no handler that acts
            // on that webhook beyond logging it — see AdyenWebhookController.
            const response = await this.request(`/payments/${params.pspReference}/cancels`, {
                merchantAccount: params.merchantAccount,
                reference: params.reference,
            });
            return { success: response.status === "received" };
        }
        catch (err) {
            logger_1.Logger.error("Adyen cancelPayment failed", { error: err.message });
            return { success: false, failureReason: err.message };
        }
    }
    async createRefund(params) {
        try {
            const response = await this.request(`/payments/${params.pspReference}/refunds`, {
                amount: {
                    value: this.toMinorUnits(params.amount),
                    currency: params.currency,
                },
                merchantAccount: params.merchantAccount,
                reference: params.reference,
            });
            return {
                success: response.status === "received",
                status: response.status === "received" ? "pending" : "failed",
                pspReference: response.pspReference ?? params.pspReference,
            };
        }
        catch (err) {
            logger_1.Logger.error("Adyen createRefund failed", { error: err.message });
            return {
                success: false,
                status: "failed",
                pspReference: params.pspReference,
                failureReason: err.message,
            };
        }
    }
    async retrieveRefundStatus(params) {
        try {
            // Adyen's Checkout API has no direct "get refund by pspReference"
            // endpoint the way Stripe does — status is meant to arrive purely
            // via webhook. This falls back to reportedly-not-yet-final if the
            // webhook simply hasn't landed. There is a Adyen Reporting API that
            // *can* answer this out-of-band, but wiring it in is a separate,
            // larger integration than this stub covers — flagging rather than
            // faking a lookup that doesn't exist in the Checkout API surface.
            logger_1.Logger.warn("Adyen has no direct refund-status lookup in the Checkout API — reconciliation for Adyen refunds cannot poll status, only wait for the webhook or the Reporting API (not integrated)", { pspReference: params.pspReference });
            return {
                success: false,
                status: "pending",
                pspReference: params.pspReference,
            };
        }
        catch (err) {
            logger_1.Logger.error("Adyen retrieveRefundStatus failed", { error: err.message });
            return {
                success: false,
                status: "failed",
                pspReference: params.pspReference,
                failureReason: err.message,
            };
        }
    }
    mapRefusalReason(reason) {
        if (!reason)
            return index_types_1.PaymentFailureCode.GATEWAY_ERROR;
        const r = reason.toLowerCase();
        if (r.includes("insufficient"))
            return index_types_1.PaymentFailureCode.INSUFFICIENT_FUNDS;
        if (r.includes("expired"))
            return index_types_1.PaymentFailureCode.EXPIRED_CARD;
        if (r.includes("invalid") || r.includes("incorrect number"))
            return index_types_1.PaymentFailureCode.INVALID_CARD;
        if (r.includes("fraud"))
            return index_types_1.PaymentFailureCode.FRAUD_SUSPECTED;
        if (r.includes("refused") || r.includes("declined"))
            return index_types_1.PaymentFailureCode.CARD_DECLINED;
        return index_types_1.PaymentFailureCode.GATEWAY_ERROR;
    }
}
exports.AdyenService = AdyenService;
