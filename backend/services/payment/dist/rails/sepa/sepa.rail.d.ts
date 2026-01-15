import { PaymentMethod } from "@shared/generated/prisma";
import { IPaymentRail, AuthorizationRequest, AuthorizationResponse, CaptureResponse, VoidResponse, RefundResponse, PaymentStatus, RailHealthStatus, WebhookProcessResult } from "../base/payment.base.interface";
/** --------------------- SEPA RAIL --------------------- */
export interface SEPARailConfig {
    baseUrl: string;
    apiKey: string;
    webhookSecret: string;
}
export declare class SEPARail implements IPaymentRail {
    readonly name = "SEPA Bank Transfer";
    readonly supportedMethods: PaymentMethod[];
    readonly supportedCurrencies: string[];
    readonly supportedCountries: string[];
    private baseUrl;
    private apiKey;
    private webhookSecret;
    constructor(config: SEPARailConfig);
    initialize(): Promise<void>;
    healthCheck(): Promise<RailHealthStatus>;
    authorizePayment(request: AuthorizationRequest): Promise<AuthorizationResponse>;
    capturePayment(authId: string, amount?: number): Promise<CaptureResponse>;
    voidPayment(authId: string): Promise<VoidResponse>;
    refundPayment(transactionId: string, amount?: number): Promise<RefundResponse>;
    getPaymentStatus(externalId: string): Promise<PaymentStatus>;
    validateWebhook(payload: any, signature: string): boolean;
    processWebhook(payload: any): Promise<WebhookProcessResult>;
    private mapStatus;
    private calculateSEPAFee;
    private makeRequest;
}
