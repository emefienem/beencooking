import { Currency } from "@shared/generated/prisma";
import { Logger } from "@shared/logger/logger";
import { PaymentFailureCode } from "@shared/types/index.types";

export interface AdyenChargeResult {
  success: boolean;
  status: "succeeded" | "requires_action" | "failed";
  pspReference: string;
  action?: Record<string, any>;
  failureCode?: PaymentFailureCode;
  failureReason?: string;
}

export interface AdyenRefundResult {
  success: boolean;
  status: "pending" | "succeeded" | "failed";
  pspReference: string;
  failureReason?: string;
}

export class AdyenService {
  private readonly baseUrl: string;

  constructor(
    private apiKey: string,
    environment: "test" | "live" = "test",
    liveUrlPrefix?: string,
  ) {
    if (!apiKey) throw new Error("ADYEN_API_KEY is not configured");
    this.baseUrl =
      environment === "live"
        ? `https://${liveUrlPrefix}-checkout-live.adyenpayments.com/checkout/v71`
        : "https://checkout-test.adyen.com/v71";
  }

  private async request<T>(
    path: string,
    body: Record<string, any>,
  ): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": this.apiKey },
      body: JSON.stringify(body),
    });

    const json = await res.json();
    if (!res.ok) {
      Logger.error("Adyen API error", { path, status: res.status, body: json });
      throw new Error(json.message || `Adyen request failed (${res.status})`);
    }
    return json as T;
  }

  private toMinorUnits(amount: number): number {
    return Math.round(amount * 100);
  }

  async createPayment(params: {
    amount: number;
    currency: Currency;
    merchantAccount: string;
    paymentMethod: Record<string, any>;
    reference: string; // internal payment intent id — doubles as idempotency key
    returnUrl: string;
  }): Promise<AdyenChargeResult> {
    try {
      const response = await this.request<any>("/payments", {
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

      if (
        [
          "RedirectShopper",
          "IdentifyShopper",
          "ChallengeShopper",
          "Pending",
        ].includes(response.resultCode)
      ) {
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
    } catch (err: any) {
      Logger.error("Adyen createPayment failed", { error: err.message });
      return {
        success: false,
        status: "failed",
        pspReference: "",
        failureCode: PaymentFailureCode.GATEWAY_ERROR,
        failureReason: err.message,
      };
    }
  }

  async cancelPayment(params: {
    pspReference: string;
    merchantAccount: string;
    reference: string;
  }): Promise<{ success: boolean; failureReason?: string }> {
    try {
      // Adyen's /cancels endpoint accepts a request for any payment that
      // hasn't reached a final state yet and returns an async
      // acknowledgment (status "received") — actual cancellation is
      // confirmed later via a CANCELLATION webhook notification, same
      // async shape as refunds. There is currently no handler that acts
      // on that webhook beyond logging it — see AdyenWebhookController.
      const response = await this.request<any>(
        `/payments/${params.pspReference}/cancels`,
        {
          merchantAccount: params.merchantAccount,
          reference: params.reference,
        },
      );

      return { success: response.status === "received" };
    } catch (err: any) {
      Logger.error("Adyen cancelPayment failed", { error: err.message });
      return { success: false, failureReason: err.message };
    }
  }

  async createRefund(params: {
    pspReference: string;
    amount: number;
    currency: Currency;
    merchantAccount: string;
    reference: string;
  }): Promise<AdyenRefundResult> {
    try {
      const response = await this.request<any>(
        `/payments/${params.pspReference}/refunds`,
        {
          amount: {
            value: this.toMinorUnits(params.amount),
            currency: params.currency,
          },
          merchantAccount: params.merchantAccount,
          reference: params.reference,
        },
      );

      return {
        success: response.status === "received",
        status: response.status === "received" ? "pending" : "failed",
        pspReference: response.pspReference ?? params.pspReference,
      };
    } catch (err: any) {
      Logger.error("Adyen createRefund failed", { error: err.message });
      return {
        success: false,
        status: "failed",
        pspReference: params.pspReference,
        failureReason: err.message,
      };
    }
  }

  async retrieveRefundStatus(params: {
    pspReference: string;
    merchantAccount: string;
  }): Promise<AdyenRefundResult> {
    try {
      // Adyen's Checkout API has no direct "get refund by pspReference"
      // endpoint the way Stripe does — status is meant to arrive purely
      // via webhook. This falls back to reportedly-not-yet-final if the
      // webhook simply hasn't landed. There is a Adyen Reporting API that
      // *can* answer this out-of-band, but wiring it in is a separate,
      // larger integration than this stub covers — flagging rather than
      // faking a lookup that doesn't exist in the Checkout API surface.
      Logger.warn(
        "Adyen has no direct refund-status lookup in the Checkout API — reconciliation for Adyen refunds cannot poll status, only wait for the webhook or the Reporting API (not integrated)",
        { pspReference: params.pspReference },
      );
      return {
        success: false,
        status: "pending",
        pspReference: params.pspReference,
      };
    } catch (err: any) {
      Logger.error("Adyen retrieveRefundStatus failed", { error: err.message });
      return {
        success: false,
        status: "failed",
        pspReference: params.pspReference,
        failureReason: err.message,
      };
    }
  }

  private mapRefusalReason(reason?: string): PaymentFailureCode {
    if (!reason) return PaymentFailureCode.GATEWAY_ERROR;
    const r = reason.toLowerCase();
    if (r.includes("insufficient"))
      return PaymentFailureCode.INSUFFICIENT_FUNDS;
    if (r.includes("expired")) return PaymentFailureCode.EXPIRED_CARD;
    if (r.includes("invalid") || r.includes("incorrect number"))
      return PaymentFailureCode.INVALID_CARD;
    if (r.includes("fraud")) return PaymentFailureCode.FRAUD_SUSPECTED;
    if (r.includes("refused") || r.includes("declined"))
      return PaymentFailureCode.CARD_DECLINED;
    return PaymentFailureCode.GATEWAY_ERROR;
  }
}
