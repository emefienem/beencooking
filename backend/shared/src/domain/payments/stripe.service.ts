import Stripe from "stripe";
import { Currency } from "@shared/generated/prisma";
import { Logger } from "@shared/logger/logger";
import { PaymentFailureCode } from "@shared/types/index.types";

export interface StripeConfirmResult {
  success: boolean;
  status: "succeeded" | "requires_action" | "failed";
  stripePaymentIntentId: string;
  clientSecret?: string;
  chargeId?: string;
  failureCode?: PaymentFailureCode;
  failureReason?: string;
}

export interface StripeRefundResult {
  success: boolean;
  status: "pending" | "succeeded" | "failed";
  stripeRefundId: string;
  failureReason?: string;
}

export class StripeService {
  private stripe: Stripe;

  constructor(secretKey: string) {
    if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not configured");
    this.stripe = new Stripe(secretKey);
  }

  /** Stripe wants the smallest currency unit. EUR is 2-decimal — fine for the
   *  current EUR-only live scope. Revisit if a zero-decimal currency (JPY etc.)
   *  is ever added to Currency enum. */
  private toMinorUnits(amount: number): number {
    return Math.round(amount * 100);
  }

  async createAndConfirmPaymentIntent(params: {
    amount: number;
    currency: Currency;
    paymentMethodId: string; // pm_... from Stripe.js on the client
    internalPaymentIntentId: string; // used as idempotency key
    merchantId: string;
    returnUrl: string;
    offSession?: boolean;
  }): Promise<StripeConfirmResult> {
    try {
      const pi = await this.stripe.paymentIntents.create(
        {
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
        },
        { idempotencyKey: params.internalPaymentIntentId },
      );

      return this.mapPaymentIntent(pi);
    } catch (err: any) {
      Logger.error("Stripe confirm failed", {
        error: err.message,
        type: err.type,
        code: err.code,
      });

      if (err.code === "authentication_required") {
        return {
          success: false,
          status: "failed",
          stripePaymentIntentId: err.payment_intent?.id ?? "",
          failureCode: PaymentFailureCode.FRAUD_SUSPECTED,
          failureReason:
            "Card requires authentication — cannot complete unattended.",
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

  async retrievePaymentIntent(
    stripePaymentIntentId: string,
  ): Promise<StripeConfirmResult> {
    const pi = await this.stripe.paymentIntents.retrieve(stripePaymentIntentId);
    return this.mapPaymentIntent(pi);
  }

  async cancelPaymentIntent(
    stripePaymentIntentId: string,
    reason: Stripe.PaymentIntentCancelParams.CancellationReason = "requested_by_customer",
  ): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.cancel(stripePaymentIntentId, {
      cancellation_reason: reason,
    });
  }

  async createRefund(params: {
    chargeId: string;
    amount: number;
    currency: Currency;
    idempotencyKey: string;
    reason?: string;
  }): Promise<StripeRefundResult> {
    try {
      const refund = await this.stripe.refunds.create(
        {
          charge: params.chargeId,
          amount: this.toMinorUnits(params.amount),
          reason: this.mapRefundReason(params.reason),
        },
        { idempotencyKey: params.idempotencyKey },
      );

      return this.mapRefund(refund);
    } catch (err: any) {
      Logger.error("Stripe refund failed", {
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

  async retrieveRefund(stripeRefundId: string): Promise<StripeRefundResult> {
    const refund = await this.stripe.refunds.retrieve(stripeRefundId);
    return this.mapRefund(refund);
  }

  async retrieveDispute(stripeDisputeId: string): Promise<Stripe.Dispute> {
    return this.stripe.disputes.retrieve(stripeDisputeId);
  }

  constructWebhookEvent(
    rawBody: Buffer,
    signature: string,
    webhookSecret: string,
  ): Stripe.Event {
    return this.stripe.webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret,
    );
  }

  private mapPaymentIntent(pi: Stripe.PaymentIntent): StripeConfirmResult {
    if (pi.status === "succeeded") {
      const charge = pi.latest_charge;
      return {
        success: true,
        status: "succeeded",
        stripePaymentIntentId: pi.id,
        chargeId: typeof charge === "string" ? charge : charge?.id,
      };
    }

    if (
      pi.status === "requires_action" ||
      pi.status === "requires_confirmation"
    ) {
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
      failureCode: PaymentFailureCode.GATEWAY_ERROR,
      failureReason: pi.last_payment_error?.message ?? "Payment failed",
    };
  }

  private mapRefund(refund: Stripe.Refund): StripeRefundResult {
    const success = refund.status === "succeeded";
    const status: StripeRefundResult["status"] =
      refund.status === "succeeded"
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
  private mapRefundReason(
    reason?: string,
  ): Stripe.RefundCreateParams.Reason | undefined {
    const allowed: Stripe.RefundCreateParams.Reason[] = [
      "duplicate",
      "fraudulent",
      "requested_by_customer",
    ];
    return allowed.includes(reason as Stripe.RefundCreateParams.Reason)
      ? (reason as Stripe.RefundCreateParams.Reason)
      : undefined;
  }

  private mapDeclineCode(
    code?: string,
    declineCode?: string,
  ): PaymentFailureCode {
    if (declineCode === "insufficient_funds")
      return PaymentFailureCode.INSUFFICIENT_FUNDS;
    if (declineCode === "expired_card") return PaymentFailureCode.EXPIRED_CARD;
    if (code === "card_declined") return PaymentFailureCode.CARD_DECLINED;
    if (code === "incorrect_number" || code === "invalid_number")
      return PaymentFailureCode.INVALID_CARD;
    if (declineCode === "fraudulent" || declineCode === "stolen_card")
      return PaymentFailureCode.FRAUD_SUSPECTED;
    return PaymentFailureCode.GATEWAY_ERROR;
  }

  async retrieveConnectedAccountPayout(
    connectedAccountId: string,
    payoutId: string,
  ): Promise<Stripe.Payout> {
    return this.stripe.payouts.retrieve(
      payoutId,
      {},
      {
        stripeAccount: connectedAccountId,
      },
    );
  }

  async lookupTransferByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<Stripe.Transfer | null> {
    const transfers = await this.stripe.transfers.list({ limit: 20 });
    return (
      transfers.data.find(
        (t) =>
          t.metadata?.internalPayoutId ===
          idempotencyKey.replace("transfer:", ""),
      ) ?? null
    );
  }

  async lookupPayoutByIdempotencyKey(
    connectedAccountId: string,
    idempotencyKey: string,
  ): Promise<Stripe.Payout | null> {
    const payouts = await this.stripe.payouts.list(
      { limit: 20 },
      { stripeAccount: connectedAccountId },
    );
    return (
      payouts.data.find(
        (p) =>
          p.metadata?.internalPayoutId ===
          idempotencyKey.replace("payout:", ""),
      ) ?? null
    );
  }

  async createConnectedAccount(params: {
    country: string;
    email?: string;
  }): Promise<Stripe.Account> {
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

  async createAccountLink(params: {
    accountId: string;
    refreshUrl: string;
    returnUrl: string;
    type: Stripe.AccountLinkCreateParams.Type;
  }): Promise<Stripe.AccountLink> {
    return this.stripe.accountLinks.create({
      account: params.accountId,
      type: params.type,
      refresh_url: params.refreshUrl,
      return_url: params.returnUrl,
    });
  }

  async retrieveConnectedAccount(accountId: string): Promise<Stripe.Account> {
    return this.stripe.accounts.retrieve(accountId);
  }

  /** Platform balance -> connected account balance. */
  async createTransfer(params: {
    connectedAccountId: string;
    amount: number;
    currency: Currency;
    idempotencyKey: string;
  }) {
    try {
      const transfer = await this.stripe.transfers.create(
        {
          amount: this.toMinorUnits(params.amount),
          currency: params.currency.toLowerCase(),
          destination: params.connectedAccountId,
          metadata: {
            internalPayoutId: params.idempotencyKey.replace("transfer:", ""),
          },
        },
        { idempotencyKey: params.idempotencyKey },
      );
      return {
        success: true,
        status: "succeeded" as const,
        stripeTransferId: transfer.id,
      };
    } catch (err: any) {
      Logger.error("Stripe transfer failed", {
        error: err.message,
        type: err.type,
        code: err.code,
      });
      return {
        success: false,
        status: "failed" as const,
        failureReason: err.message,
      };
    }
  }

  async createConnectedAccountPayout(params: {
    connectedAccountId: string;
    amount: number;
    currency: Currency;
    idempotencyKey: string;
  }): Promise<{
    success: boolean;
    status: "pending" | "in_transit" | "paid" | "failed";
    stripePayoutId: string;
    failureReason?: string;
  }> {
    try {
      const payout = await this.stripe.payouts.create(
        {
          amount: this.toMinorUnits(params.amount),
          currency: params.currency.toLowerCase(),
          metadata: {
            internalPayoutId: params.idempotencyKey.replace("payout:", ""),
          },
        },
        {
          idempotencyKey: params.idempotencyKey,
          stripeAccount: params.connectedAccountId,
        },
      );
      return {
        success: payout.status !== "failed" && payout.status !== "canceled",
        status: payout.status as any,
        stripePayoutId: payout.id,
      };
    } catch (err: any) {
      Logger.error("Stripe connected-account payout failed", {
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
