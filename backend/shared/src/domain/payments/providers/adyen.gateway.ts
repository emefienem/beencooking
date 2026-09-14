import { PaymentProvider } from "@shared/generated/prisma";
import { AdyenService } from "../adyen.service";
import {
  PaymentProviderGateway,
  ChargeCardParams,
  UnifiedChargeResult,
  RefundParams,
  UnifiedRefundResult,
  UnifiedCancelResult,
  CancelChargeParams,
} from "./types";

const NON_RETRYABLE_FAILURE_CODES = new Set([
  "insufficient_funds",
  "card_declined",
  "invalid_card",
  "expired_card",
  "fraud_suspected",
]);

export class AdyenPaymentGateway implements PaymentProviderGateway {
  readonly provider = PaymentProvider.ADYEN;
  readonly supportsPayouts = false;
  constructor(private adyenService: AdyenService) {}

  async chargeCard(params: ChargeCardParams): Promise<UnifiedChargeResult> {
    if (!params.adyenPaymentMethod) {
      throw new Error("adyenPaymentMethod is required for Adyen charges");
    }
    if (!params.merchantAdyenAccount) {
      throw new Error("Merchant has no Adyen merchant account configured");
    }

    const result = await this.adyenService.createPayment({
      amount: params.amount,
      currency: params.currency,
      merchantAccount: params.merchantAdyenAccount,
      paymentMethod: params.adyenPaymentMethod,
      reference: params.internalPaymentIntentId,
      returnUrl: params.returnUrl,
    });

    return {
      success: result.success,
      status: result.status,
      provider: this.provider,
      providerPaymentId: result.pspReference,
      actionPayload: result.action,
      chargeId: result.pspReference,
      failureCode: result.failureCode,
      failureReason: result.failureReason,
      retryableWithOtherProvider: result.failureCode
        ? !NON_RETRYABLE_FAILURE_CODES.has(result.failureCode)
        : false,
    };
  }

  async refund(params: RefundParams): Promise<UnifiedRefundResult> {
    if (!params.merchantAdyenAccount) {
      throw new Error("Merchant has no Adyen merchant account configured");
    }

    const result = await this.adyenService.createRefund({
      pspReference: params.providerChargeId,
      amount: params.amount,
      currency: params.currency,
      merchantAccount: params.merchantAdyenAccount,
      reference: params.idempotencyKey,
    });

    return {
      success: result.success,
      status: result.status,
      provider: this.provider,
      providerRefundId: result.pspReference,
      failureReason: result.failureReason,
    };
  }

  async retrieveRefund(params: {
    providerRefundId: string;
    merchantAdyenAccount?: string;
  }): Promise<UnifiedRefundResult> {
    if (!params.merchantAdyenAccount) {
      throw new Error(
        "merchantAdyenAccount is required to check an Adyen refund's status",
      );
    }
    const result = await this.adyenService.retrieveRefundStatus({
      pspReference: params.providerRefundId,
      merchantAccount: params.merchantAdyenAccount,
    });
    return {
      success: result.success,
      status: result.status,
      provider: this.provider,
      providerRefundId: result.pspReference,
      failureReason: result.failureReason,
    };
  }

  async cancelPendingCharge(
    params: CancelChargeParams,
  ): Promise<UnifiedCancelResult> {
    if (!params.merchantAdyenAccount) {
      throw new Error(
        "merchantAdyenAccount is required to cancel an Adyen payment",
      );
    }

    const result = await this.adyenService.cancelPayment({
      pspReference: params.providerPaymentId,
      merchantAccount: params.merchantAdyenAccount,
      reference: params.internalReference ?? params.providerPaymentId,
    });

    return {
      success: result.success,
      // Adyen's /cancels is fire-and-forget-ack, not a synchronous outcome —
      // "received" means Adyen accepted the request, not that the payment
      // is actually canceled yet. The real confirmation is the
      // CANCELLATION webhook notification, which is logged but not
      // reconciled anywhere yet — see AdyenWebhookController.
      status: result.success ? "pending" : "failed",
      provider: this.provider,
      failureReason: result.failureReason,
    };
  }
}
