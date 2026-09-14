import { Currency, PaymentProvider } from "@shared/generated/prisma";
import { PaymentFailureCode } from "@shared/types/index.types";

export interface ChargeCardParams {
  amount: number;
  currency: Currency;
  internalPaymentIntentId: string;
  merchantId: string;
  returnUrl: string;
  offSession?: boolean;
  stripePaymentMethodId?: string;
  adyenPaymentMethod?: Record<string, any>; // raw Adyen Drop-in/Components payload
  merchantAdyenAccount?: string; // required for Adyen, ignored by Stripe
}

export interface UnifiedChargeResult {
  success: boolean;
  status: "succeeded" | "requires_action" | "failed";
  provider: PaymentProvider;
  providerPaymentId: string; // stripe PaymentIntent id / Adyen pspReference
  clientSecret?: string; // stripe only
  actionPayload?: Record<string, any>; // adyen only — 3DS/redirect action object
  chargeId?: string;
  failureCode?: PaymentFailureCode;
  failureReason?: string;
  retryableWithOtherProvider?: boolean;
}

export interface RefundParams {
  providerChargeId: string;
  amount: number;
  currency: Currency;
  idempotencyKey: string;
  reason?: string;
  merchantAdyenAccount?: string;
}

export interface UnifiedRefundResult {
  success: boolean;
  status: "pending" | "succeeded" | "failed";
  provider: PaymentProvider;
  providerRefundId: string;
  failureReason?: string;
}

export interface CancelChargeParams {
  /** Stripe PaymentIntent id, or Adyen pspReference — whichever this
   *  provider's chargeCard() originally returned as providerPaymentId. */
  providerPaymentId: string;
  merchantAdyenAccount?: string;
  /** Used as Adyen's `reference` on the cancel request — pass the internal
   *  payment intent id for traceability. Ignored by Stripe. */
  internalReference?: string;
}

export interface UnifiedCancelResult {
  success: boolean;
  /**
   * "canceled": provider confirmed synchronously (Stripe).
   * "pending": provider accepted the cancel request but confirmation is
   *   async (Adyen — arrives via a CANCELLATION webhook, not yet wired up
   *   to update anything further; see AdyenWebhookController).
   * "failed": provider rejected the cancel outright (e.g. already captured).
   */
  status: "canceled" | "pending" | "failed";
  provider: PaymentProvider;
  failureReason?: string;
}

export interface PaymentProviderGateway {
  readonly provider: PaymentProvider;
  readonly supportsPayouts: boolean;
  chargeCard(params: ChargeCardParams): Promise<UnifiedChargeResult>;
  refund(params: RefundParams): Promise<UnifiedRefundResult>;
  retrieveRefund(params: {
    providerRefundId: string;
    merchantAdyenAccount?: string;
  }): Promise<UnifiedRefundResult>;
  cancelPendingCharge(params: CancelChargeParams): Promise<UnifiedCancelResult>;
}

const ADYEN_CHARGEBACK_REASON_LABELS: Record<string, string> = {
  "10.1": "Card recovery bulletin",
  "10.2": "Lost card fraud",
  "10.3": "Stolen card fraud",
  "10.4": "Fraud — card-not-present transaction",
  "10.5": "Card-not-present fraud (Visa)",
  "11.1": "Card recovery bulletin",
  "11.2": "Declined authorization",
  "11.3": "No authorization obtained",
  "12.1": "Late presentment",
  "12.2": "Incorrect transaction currency",
  "12.3": "Incorrect account number",
  "12.4": "Invalid processing data",
  "12.5": "Incorrect transaction amount",
  "12.6": "Duplicate processing",
  "12.7": "Invalid data — transaction did not complete",
  "13.1": "Merchandise or services not received",
  "13.2": "Cancelled recurring transaction",
  "13.3": "Not as described / defective merchandise",
  "13.4": "Counterfeit merchandise",
  "13.5": "Misrepresentation",
  "13.6": "Credit not processed",
  "13.7": "Cancelled merchandise or services",
  "13.8": "Non-receipt of cash / cash dispute",
  "13.9": "Non-receipt of merchandise",
};

export function getAdyenChargebackReasonLabel(code?: string): string {
  if (!code) return "Chargeback (reason not specified by issuer)";
  return (
    ADYEN_CHARGEBACK_REASON_LABELS[code] ?? `Chargeback (reason code ${code})`
  );
}
