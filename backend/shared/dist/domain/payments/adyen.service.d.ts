import { Currency } from "../../generated/prisma";
import { PaymentFailureCode } from "../../types/index.types";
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
export declare class AdyenService {
    private apiKey;
    private readonly baseUrl;
    constructor(apiKey: string, environment?: "test" | "live", liveUrlPrefix?: string);
    private request;
    private toMinorUnits;
    createPayment(params: {
        amount: number;
        currency: Currency;
        merchantAccount: string;
        paymentMethod: Record<string, any>;
        reference: string;
        returnUrl: string;
    }): Promise<AdyenChargeResult>;
    cancelPayment(params: {
        pspReference: string;
        merchantAccount: string;
        reference: string;
    }): Promise<{
        success: boolean;
        failureReason?: string;
    }>;
    createRefund(params: {
        pspReference: string;
        amount: number;
        currency: Currency;
        merchantAccount: string;
        reference: string;
    }): Promise<AdyenRefundResult>;
    retrieveRefundStatus(params: {
        pspReference: string;
        merchantAccount: string;
    }): Promise<AdyenRefundResult>;
    private mapRefusalReason;
}
//# sourceMappingURL=adyen.service.d.ts.map