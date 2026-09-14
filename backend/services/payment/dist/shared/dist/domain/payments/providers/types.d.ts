import { Currency, PaymentProvider } from "../../../generated/prisma";
import { PaymentFailureCode } from "../../../types/index.types";
export interface ChargeCardParams {
    amount: number;
    currency: Currency;
    internalPaymentIntentId: string;
    merchantId: string;
    returnUrl: string;
    offSession?: boolean;
    stripePaymentMethodId?: string;
    adyenPaymentMethod?: Record<string, any>;
    merchantAdyenAccount?: string;
}
export interface UnifiedChargeResult {
    success: boolean;
    status: "succeeded" | "requires_action" | "failed";
    provider: PaymentProvider;
    providerPaymentId: string;
    clientSecret?: string;
    actionPayload?: Record<string, any>;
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
export declare function getAdyenChargebackReasonLabel(code?: string): string;
//# sourceMappingURL=types.d.ts.map