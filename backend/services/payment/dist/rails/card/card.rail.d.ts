import { PaymentMethod } from "@shared/generated/prisma";
import { AuthorizationRequest, AuthorizationResponse, CaptureResponse, IPaymentRail, PaymentStatus, RailHealthStatus, RefundResponse, VoidResponse, WebhookProcessResult } from "../base/payment.base.interface";
export interface CardRailConfig {
    baseUrl: string;
    apiKey: string;
    merchantAccount: string;
    webhookSecret: string;
}
export declare class CardProcessingRail implements IPaymentRail {
    readonly name = "Card Processing";
    readonly supportedMethods: PaymentMethod[];
    readonly supportedCurrencies: string[];
    private baseUrl;
    private apiKey;
    private merchantAccount;
    private webhookSecret;
    readonly supportedCountries: string[];
    constructor(config: CardRailConfig);
    initialize(): Promise<void>;
    healthCheck(): Promise<RailHealthStatus>;
    authorizePayment(request: AuthorizationRequest): Promise<AuthorizationResponse>;
    capturePayment(authId: string, amount?: number): Promise<CaptureResponse>;
    voidPayment(authId: string): Promise<VoidResponse>;
    refundPayment(transactionId: string, amount?: number): Promise<RefundResponse>;
    getPaymentStatus(externalId: string): Promise<PaymentStatus>;
    processWebhook(payload: any): Promise<WebhookProcessResult>;
    /** -------------------------- INTERNAL HELPERS -------------------------- */
    private buildAuthorizationRequest;
    private mapAuthorizationResponse;
    private mapResultCode;
    private mapStatus;
    private calculateFee;
    private makeRequest;
}
