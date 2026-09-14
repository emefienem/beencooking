import { AdyenService } from "../adyen.service";
import { PaymentProviderGateway, ChargeCardParams, UnifiedChargeResult, RefundParams, UnifiedRefundResult, UnifiedCancelResult, CancelChargeParams } from "./types";
export declare class AdyenPaymentGateway implements PaymentProviderGateway {
    private adyenService;
    readonly provider: "ADYEN";
    readonly supportsPayouts = false;
    constructor(adyenService: AdyenService);
    chargeCard(params: ChargeCardParams): Promise<UnifiedChargeResult>;
    refund(params: RefundParams): Promise<UnifiedRefundResult>;
    retrieveRefund(params: {
        providerRefundId: string;
        merchantAdyenAccount?: string;
    }): Promise<UnifiedRefundResult>;
    cancelPendingCharge(params: CancelChargeParams): Promise<UnifiedCancelResult>;
}
//# sourceMappingURL=adyen.gateway.d.ts.map