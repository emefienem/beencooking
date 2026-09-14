"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StripeWebhookController = void 0;
const express_1 = require("express");
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
class StripeWebhookController {
    constructor(stripeService, paymentService, refundService, disputeService, webhookSecret, payoutService, stripeConnectService) {
        this.stripeService = stripeService;
        this.paymentService = paymentService;
        this.refundService = refundService;
        this.disputeService = disputeService;
        this.webhookSecret = webhookSecret;
        this.payoutService = payoutService;
        this.stripeConnectService = stripeConnectService;
        this.handlers = {
            "payment_intent.succeeded": this.handlePaymentIntentWebhook.bind(this),
            "payment_intent.payment_failed": this.handlePaymentIntentWebhook.bind(this),
            "payment_intent.canceled": this.handlePaymentIntentWebhook.bind(this),
            "refund.updated": this.handleRefundUpdated.bind(this),
            "charge.dispute.created": this.handleDisputeCreated.bind(this),
            "charge.dispute.closed": this.handleDisputeClosed.bind(this),
            "payout.paid": this.handlePayoutWebhook.bind(this),
            "payout.failed": this.handlePayoutWebhook.bind(this),
            "account.updated": this.handleAccountUpdated.bind(this),
        };
        this.router = (0, express_1.Router)();
        // NOTE: this route must receive the RAW body, not JSON-parsed
        this.router.post("/", this.handleWebhook.bind(this));
    }
    async handleWebhook(req, res) {
        const signature = req.headers["stripe-signature"];
        if (!signature)
            return res.status(400).send("Missing stripe-signature header");
        let event;
        try {
            event = this.stripeService.constructWebhookEvent(req.body, signature, this.webhookSecret);
        }
        catch (err) {
            logger_1.Logger.error("Stripe webhook signature verification failed", {
                error: err.message,
            });
            return res.status(400).send(`Webhook signature verification failed`);
        }
        try {
            await this.dispatch(event);
            return res.json({ received: true });
        }
        catch (err) {
            logger_1.Logger.error("Stripe webhook handler failed", {
                error: err.message,
                eventType: event.type,
            });
            // 500 so Stripe retries — don't 200 a failed finalize
            return res.status(500).json({ error: "Webhook handler failed" });
        }
    }
    async dispatch(event) {
        const handler = this.handlers[event.type];
        if (!handler) {
            logger_1.Logger.info("Unhandled Stripe webhook", {
                eventType: event.type,
            });
            return;
        }
        await handler(event);
    }
    /** payment_intent.succeeded / payment_intent.payment_failed — completes a
     *  payment that returned "requires_action" (3DS challenge) from
     *  processPayment and is now finalized asynchronously. */
    async handlePaymentIntentWebhook(event) {
        await this.paymentService.handleStripeWebhookEvent(event);
    }
    /** refund.updated — settles a refund that createRefund() left PENDING. */
    async handleRefundUpdated(event) {
        const refund = event.data.object;
        await this.refundService.finalizeRefund({
            provider: prisma_1.PaymentProvider.STRIPE,
            providerRefundId: refund.id,
            succeeded: refund.status === "succeeded",
            providerEventId: event.id,
        });
    }
    /** charge.dispute.created — the customer's bank opened a dispute via
     *  Stripe. This is the ONLY way a LIVE dispute gets created; merchants
     *  cannot open one via the API. */
    async handleDisputeCreated(event) {
        const dispute = event.data.object;
        await this.disputeService.createDisputeFromStripeEvent(dispute);
    }
    /** charge.dispute.closed — Stripe has a final won/lost outcome. Non-terminal
     *  intermediate states (needs_response, under_review) are filtered out
     *  inside resolveDisputeFromStripeEvent. */
    async handleDisputeClosed(event) {
        const dispute = event.data.object;
        await this.disputeService.resolveDisputeFromStripeEvent(dispute);
    }
    async handlePayoutWebhook(event) {
        const payout = event.data.object;
        const connectedAccountId = event.account;
        await this.payoutService.finalizePayoutFromWebhook(event.id, payout, connectedAccountId);
    }
    async handleAccountUpdated(event) {
        const account = event.data.object;
        await this.stripeConnectService.syncAccountStatus(account);
    }
}
exports.StripeWebhookController = StripeWebhookController;
