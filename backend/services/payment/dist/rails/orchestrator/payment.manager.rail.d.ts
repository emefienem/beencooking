import { PaymentMethod } from "@shared/generated/prisma";
import { AuthorizationRequest, AuthorizationResponse, CaptureResponse, IPaymentRail, RailHealthStatus, RefundResponse, VoidResponse } from "../base/payment.base.interface";
export declare class PaymentManager {
    private rails;
    registerRail(method: PaymentMethod, rail: IPaymentRail): void;
    initialize(): Promise<void>;
    healthCheck(): Promise<Map<PaymentMethod, RailHealthStatus>>;
    getRail(method: PaymentMethod): IPaymentRail;
    authorizePayment(method: PaymentMethod, request: AuthorizationRequest): Promise<AuthorizationResponse>;
    capturePayment(method: PaymentMethod, authId: string, amount?: number): Promise<CaptureResponse>;
    voidPayment(method: PaymentMethod, authId: string): Promise<VoidResponse>;
    refundPayment(method: PaymentMethod, transactionId: string, amount?: number): Promise<RefundResponse>;
}
