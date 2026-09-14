"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdyenWebhookController = void 0;
// backend/services/payment/src/controller/adyen-webhook.controller.ts
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
const types_1 = require("@shared/domain/payments/providers/types");
class AdyenWebhookController {
    constructor(refundService, paymentService, disputeService, hmacKey) {
        this.refundService = refundService;
        this.paymentService = paymentService;
        this.disputeService = disputeService;
        this.hmacKey = hmacKey;
        this.router = (0, express_1.Router)();
        this.router.post("/", this.handleWebhook.bind(this));
    }
    async handleWebhook(req, res) {
        const body = req.body;
        if (!body?.notificationItems?.length) {
            logger_1.Logger.warn("Adyen webhook received with no notificationItems");
            return res.status(400).send("Invalid payload");
        }
        const isProduction = process.env.NODE_ENV === "production";
        if (isProduction && !this.hmacKey) {
            logger_1.Logger.error("Adyen webhook received in production with no HMAC key configured — rejecting all notifications");
            return res.status(500).send("Webhook not configured");
        }
        for (const item of body.notificationItems) {
            const notification = item.NotificationRequestItem;
            if (this.hmacKey && !this.verifyHmac(notification)) {
                logger_1.Logger.error("Adyen webhook HMAC verification failed — rejecting item", {
                    pspReference: notification.pspReference,
                    eventCode: notification.eventCode,
                });
                continue;
            }
            try {
                await this.dispatch(notification);
            }
            catch (err) {
                logger_1.Logger.error("Adyen webhook item handling failed", {
                    error: err.message,
                    eventCode: notification.eventCode,
                    pspReference: notification.pspReference,
                });
            }
        }
        return res.status(200).send("[accepted]");
    }
    async dispatch(notification) {
        switch (notification.eventCode) {
            case "REFUND":
                await this.handleRefundNotification(notification);
                break;
            case "AUTHORISATION":
                await this.paymentService.handleAdyenAuthorisationWebhook({
                    merchantReference: notification.merchantReference,
                    pspReference: notification.pspReference,
                    success: notification.success === "true",
                    refusalReason: notification.additionalData?.refusalReason,
                    adyenEventId: notification.pspReference,
                });
                break;
            case "CANCELLATION":
                // Confirms (or denies) a cancel request made via cancelPendingCharge.
                // Currently logged only — no further state change happens here,
                // since the local PaymentIntent was already optimistically marked
                // CANCELLED at request time (see PaymentService.cancelPaymentIntent).
                // If notification.success === "false" here, that means Adyen
                // rejected the cancellation (e.g. the payment had already been
                // authorised) and funds may have moved despite our local state
                // saying CANCELLED — this is the exact reconciliation gap flagged
                // in cancelPendingCharge's caller. Not resolved automatically.
                logger_1.Logger.info("Adyen CANCELLATION notification received", {
                    pspReference: notification.pspReference,
                    success: notification.success,
                });
                break;
            case "CHARGEBACK":
                const rawReasonCode = notification.additionalData?.chargebackReasonCode;
                await this.disputeService.createDisputeFromAdyenEvent({
                    originalPspReference: notification.originalReference ?? notification.pspReference,
                    chargebackPspReference: notification.pspReference,
                    amount: (notification.amount?.value ?? 0) / 100,
                    currency: notification.amount?.currency ?? "EUR",
                    reasonCode: (0, types_1.getAdyenChargebackReasonLabel)(rawReasonCode),
                });
                break;
            case "CHARGEBACK_REVERSED":
                await this.disputeService.resolveDisputeFromAdyenEvent({
                    originalChargebackPspReference: notification.originalReference ?? notification.pspReference,
                    outcome: "MERCHANT_WON",
                });
                break;
            case "SECOND_CHARGEBACK":
                await this.disputeService.resolveDisputeFromAdyenEvent({
                    originalChargebackPspReference: notification.originalReference ?? notification.pspReference,
                    outcome: "CUSTOMER_WON",
                });
                break;
            case "NOTIFICATION_OF_CHARGEBACK":
                // pre-warning only — Adyen gives merchants a short window to
                // proactively refund before a real chargeback lands. No dispute
                // row is created yet; informational only.
                logger_1.Logger.info("Adyen chargeback pre-warning received (no dispute created)", { pspReference: notification.pspReference });
                break;
            default:
                logger_1.Logger.info("Unhandled Adyen webhook event", {
                    eventCode: notification.eventCode,
                });
        }
    }
    async handleRefundNotification(notification) {
        await this.refundService.finalizeRefund({
            provider: prisma_1.PaymentProvider.ADYEN,
            providerRefundId: notification.pspReference,
            succeeded: notification.success === "true",
            providerEventId: notification.pspReference,
        });
    }
    verifyHmac(notification) {
        if (!this.hmacKey)
            return false;
        const signature = notification.additionalData?.hmacSignature;
        if (!signature)
            return false;
        const fields = [
            notification.pspReference ?? "",
            notification.originalReference ?? "",
            notification.merchantAccountCode ?? "",
            notification.merchantReference ?? "",
            notification.amount?.value?.toString() ?? "",
            notification.amount?.currency ?? "",
            notification.eventCode ?? "",
            notification.success ?? "",
        ];
        const signingString = fields.join(":");
        const keyBuffer = Buffer.from(this.hmacKey, "hex");
        const computed = crypto_1.default
            .createHmac("sha256", keyBuffer)
            .update(signingString, "utf8")
            .digest("base64");
        const expected = Buffer.from(signature);
        const actual = Buffer.from(computed);
        // constant-time comparison — timingSafeEqual throws if lengths differ,
        // so guard that first rather than letting a length mismatch become an
        // unhandled exception on every mismatched signature.
        if (expected.length !== actual.length)
            return false;
        return crypto_1.default.timingSafeEqual(expected, actual);
    }
}
exports.AdyenWebhookController = AdyenWebhookController;
