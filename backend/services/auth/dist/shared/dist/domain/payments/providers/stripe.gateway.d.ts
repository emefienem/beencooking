import { StripeService } from "../stripe.service";
import { PaymentProviderGateway, ChargeCardParams, UnifiedChargeResult, RefundParams, UnifiedRefundResult, CancelChargeParams, UnifiedCancelResult } from "./types";
export declare class StripePaymentGateway implements PaymentProviderGateway {
    private stripeService;
    readonly provider: "STRIPE";
    readonly supportsPayouts = true;
    constructor(stripeService: StripeService);
    chargeCard(params: ChargeCardParams): Promise<UnifiedChargeResult>;
    refund(params: RefundParams): Promise<UnifiedRefundResult>;
    retrieveRefund(params: {
        providerRefundId: string;
    }): Promise<UnifiedRefundResult>;
    cancelPendingCharge(params: CancelChargeParams): Promise<UnifiedCancelResult>;
}
//# sourceMappingURL=stripe.gateway.d.ts.map