import { Router, Request, Response } from "express";
import Stripe from "stripe";
import { StripeService } from "@shared/domain/payments/stripe.service";
import { PaymentService } from "../service/payment.service";
import { RefundService } from "../service/refund.service";
import { DisputeService } from "@shared/domain/payments/dispute.service";
import { Logger } from "@shared/logger/logger";
import { PayoutService } from "../service/payout.service";
import { StripeConnectService } from "@shared/domain/payments/stripe-connect.service";
import { PaymentProvider } from "@shared/generated/prisma";

export class StripeWebhookController {
  public router: Router;

  constructor(
    private stripeService: StripeService,
    private paymentService: PaymentService,
    private refundService: RefundService,
    private disputeService: DisputeService,
    private webhookSecret: string,
    private payoutService: PayoutService,
    private stripeConnectService: StripeConnectService,
  ) {
    this.router = Router();
    // NOTE: this route must receive the RAW body, not JSON-parsed
    this.router.post("/", this.handleWebhook.bind(this));
  }

  private async handleWebhook(req: Request, res: Response) {
    const signature = req.headers["stripe-signature"] as string;
    if (!signature)
      return res.status(400).send("Missing stripe-signature header");

    let event: Stripe.Event;
    try {
      event = this.stripeService.constructWebhookEvent(
        req.body,
        signature,
        this.webhookSecret,
      );
    } catch (err: any) {
      Logger.error("Stripe webhook signature verification failed", {
        error: err.message,
      });
      return res.status(400).send(`Webhook signature verification failed`);
    }

    try {
      await this.dispatch(event);
      return res.json({ received: true });
    } catch (err: any) {
      Logger.error("Stripe webhook handler failed", {
        error: err.message,
        eventType: event.type,
      });
      // 500 so Stripe retries — don't 200 a failed finalize
      return res.status(500).json({ error: "Webhook handler failed" });
    }
  }

  private async dispatch(event: Stripe.Event) {
    const handler = this.handlers[event.type];

    if (!handler) {
      Logger.info("Unhandled Stripe webhook", {
        eventType: event.type,
      });
      return;
    }

    await handler(event);
  }

  private handlers: Record<string, (event: Stripe.Event) => Promise<void>> = {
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

  /** payment_intent.succeeded / payment_intent.payment_failed — completes a
   *  payment that returned "requires_action" (3DS challenge) from
   *  processPayment and is now finalized asynchronously. */
  private async handlePaymentIntentWebhook(event: Stripe.Event) {
    await this.paymentService.handleStripeWebhookEvent(event);
  }

  /** refund.updated — settles a refund that createRefund() left PENDING. */
  private async handleRefundUpdated(event: Stripe.Event) {
    const refund = event.data.object as Stripe.Refund;
    await this.refundService.finalizeRefund({
      provider: PaymentProvider.STRIPE,
      providerRefundId: refund.id,
      succeeded: refund.status === "succeeded",
      providerEventId: event.id,
    });
  }

  /** charge.dispute.created — the customer's bank opened a dispute via
   *  Stripe. This is the ONLY way a LIVE dispute gets created; merchants
   *  cannot open one via the API. */
  private async handleDisputeCreated(event: Stripe.Event) {
    const dispute = event.data.object as Stripe.Dispute;
    await this.disputeService.createDisputeFromStripeEvent(dispute);
  }

  /** charge.dispute.closed — Stripe has a final won/lost outcome. Non-terminal
   *  intermediate states (needs_response, under_review) are filtered out
   *  inside resolveDisputeFromStripeEvent. */
  private async handleDisputeClosed(event: Stripe.Event) {
    const dispute = event.data.object as Stripe.Dispute;
    await this.disputeService.resolveDisputeFromStripeEvent(dispute);
  }

  private async handlePayoutWebhook(event: Stripe.Event) {
    const payout = event.data.object as Stripe.Payout;
    const connectedAccountId = (event as any).account;
    await this.payoutService.finalizePayoutFromWebhook(
      event.id,
      payout,
      connectedAccountId,
    );
  }

  private async handleAccountUpdated(event: Stripe.Event) {
    const account = event.data.object as Stripe.Account;
    await this.stripeConnectService.syncAccountStatus(account);
  }
}
