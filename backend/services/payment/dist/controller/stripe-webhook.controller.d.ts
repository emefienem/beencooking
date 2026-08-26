import { Router } from "express";
import { StripeService } from "@shared/domain/payments/stripe.service";
import { PaymentService } from "../service/payment.service";
import { RefundService } from "../service/refund.service";
import { DisputeService } from "@shared/domain/payments/dispute.service";
import { PayoutService } from "../service/payout.service";
import { StripeConnectService } from "@shared/domain/payments/stripe-connect.service";
export declare class StripeWebhookController {
    private stripeService;
    private paymentService;
    private refundService;
    private disputeService;
    private webhookSecret;
    private payoutService;
    private stripeConnectService;
    router: Router;
    constructor(stripeService: StripeService, paymentService: PaymentService, refundService: RefundService, disputeService: DisputeService, webhookSecret: string, payoutService: PayoutService, stripeConnectService: StripeConnectService);
    private handleWebhook;
    private dispatch;
    private handlers;
    /** payment_intent.succeeded / payment_intent.payment_failed — completes a
     *  payment that returned "requires_action" (3DS challenge) from
     *  processPayment and is now finalized asynchronously. */
    private handlePaymentIntentWebhook;
    /** refund.updated — settles a refund that createRefund() left PENDING. */
    private handleRefundUpdated;
    /** charge.dispute.created — the customer's bank opened a dispute via
     *  Stripe. This is the ONLY way a LIVE dispute gets created; merchants
     *  cannot open one via the API. */
    private handleDisputeCreated;
    /** charge.dispute.closed — Stripe has a final won/lost outcome. Non-terminal
     *  intermediate states (needs_response, under_review) are filtered out
     *  inside resolveDisputeFromStripeEvent. */
    private handleDisputeClosed;
    private handlePayoutWebhook;
    private handleAccountUpdated;
}
