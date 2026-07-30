import Stripe from "stripe";
import { Currency } from "@shared/generated/prisma";
import { Logger } from "@shared/logger/logger";
import { PaymentFailureCode } from "src/types/payment.types";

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

  /**
   * LIVE refund path. Stripe moves the money — RefundService must not write
   * a SUCCEEDED Refund row unless this returns "succeeded" (or persist a
   * PENDING row + wait for the `refund.updated` webhook if "pending").
   */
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
}
