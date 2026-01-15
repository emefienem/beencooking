import { PaymentMethod } from "@shared/generated/prisma";
import { AuthorizationRequest, AuthorizationResponse, CaptureResponse, IPaymentRail, PaymentStatus, RailHealthStatus, RefundResponse, VoidResponse, WebhookProcessResult } from "../base/payment.base.interface";
import { ShardRouter } from "@shared/database/shard-router";
/** --------------------- M-PESA RAIL --------------------- */
export interface MPesaRailConfig {
    consumerKey: string;
    consumerSecret: string;
    shortCode: string;
    passkey: string;
    callbackUrl: string;
    sandbox?: boolean;
}
export declare class MPesaRail implements IPaymentRail {
    private readonly shardRouter;
    readonly name = "M-Pesa";
    readonly supportedMethods: PaymentMethod[];
    readonly supportedCurrencies: string[];
    readonly supportedCountries: string[];
    private consumerKey;
    private consumerSecret;
    private shortCode;
    private passkey;
    private callbackUrl;
    private baseUrl;
    private accessToken?;
    private tokenExpiry?;
    private mpesaContextService;
    constructor(config: MPesaRailConfig, shardRouter: ShardRouter);
    initialize(): Promise<void>;
    healthCheck(): Promise<RailHealthStatus>;
    authorizePayment(request: AuthorizationRequest): Promise<AuthorizationResponse>;
    capturePayment(authId: string, amount?: number): Promise<CaptureResponse>;
    voidPayment(authId: string): Promise<VoidResponse>;
    refundPayment(transactionId: string, amount?: number): Promise<RefundResponse>;
    getPaymentStatus(externalId: string): Promise<PaymentStatus>;
    processWebhook(payload: any): Promise<WebhookProcessResult>;
    private authenticate;
    private makeRequest;
    private getTimestamp;
    private calculateMPesaFee;
    private maskPhone;
}
