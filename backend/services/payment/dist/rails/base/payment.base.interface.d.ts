import { Currency, PaymentMethod } from "@shared/generated/prisma";
/**
 * base interface that all payment rails must implement
 * this ensures consistency across card, bank transfer, and mobile money rails
 */
export interface IPaymentRail {
    readonly name: string;
    readonly supportedMethods: PaymentMethod[];
    readonly supportedCurrencies: string[];
    readonly supportedCountries: string[];
    initialize(): Promise<void>;
    healthCheck(): Promise<RailHealthStatus>;
    authorizePayment(request: AuthorizationRequest): Promise<AuthorizationResponse>;
    capturePayment(authId: string, amount?: number): Promise<CaptureResponse>;
    voidPayment(authId: string): Promise<VoidResponse>;
    refundPayment(transactionId: string, amount?: number): Promise<RefundResponse>;
    getPaymentStatus(externalId: string): Promise<PaymentStatus>;
    processWebhook(payload: any): Promise<WebhookProcessResult>;
}
export interface RailHealthStatus {
    healthy: boolean;
    latency?: number;
    lastCheck: Date;
    details?: Record<string, any>;
}
export interface PaymentActorContext {
    actorId: string;
    deviceFingerprint?: string;
    ipAddress?: string;
    bankAccountHash?: string;
    senderNameHash?: string;
    country?: string;
    userAgent?: string;
    riskScore: number;
    riskLevel: "LOW" | "MEDIUM" | "HIGH";
    transactionCount: number;
    totalPaid: number;
    isBlocked: boolean;
}
export interface AuthorizationRequest {
    amount: number;
    currency: Currency;
    paymentIntentId: string;
    merchantId: string;
    paymentMethod: PaymentMethod;
    paymentActor: PaymentActorContext;
    billing?: BillingDetails;
    metadata?: Record<string, any>;
    card?: CardPaymentData;
    bank?: BankPaymentData;
    mobile?: MobileMoneyData;
}
export interface CardPaymentData {
    token: string;
    last4: string;
    brand: string;
    expiryMonth: number;
    expiryYear: number;
    cvv?: string;
    threeDSecure?: ThreeDSecureData;
}
export interface BankPaymentData {
    accountNumber?: string;
    routingNumber?: string;
    iban?: string;
    bic?: string;
    accountHolderName: string;
}
export interface MobileMoneyData {
    phoneNumber: string;
    provider: string;
    walletId?: string;
}
export interface ThreeDSecureData {
    version: "2.0" | "2.1" | "2.2";
    authenticationValue: string;
    transactionId: string;
    eci: string;
}
export interface BillingDetails {
    name: string;
    email: string;
    phone?: string;
    address: {
        line1: string;
        line2?: string;
        city: string;
        state: string;
        postalCode: string;
        country: string;
    };
}
export interface AuthorizationResponse {
    success: boolean;
    authorizationId: string;
    externalId: string;
    status: "authorized" | "declined" | "requires_action" | "processing";
    amount: number;
    currency: string;
    requiresAction?: boolean;
    actionUrl?: string;
    actionType?: "3ds" | "otp" | "pin";
    declineCode?: string;
    declineReason?: string;
    metadata?: Record<string, any>;
}
export interface CaptureResponse {
    success: boolean;
    captureId: string;
    externalId: string;
    amount: number;
    currency: string;
    fee?: number;
    netAmount?: number;
}
export interface VoidResponse {
    success: boolean;
    voidId: string;
    externalId: string;
}
export interface RefundResponse {
    success: boolean;
    refundId: string;
    externalId: string;
    amount: number;
    currency: string;
    fee?: number;
    status: "pending" | "succeeded" | "failed";
}
export interface PaymentStatus {
    externalId: string;
    status: "authorized" | "captured" | "voided" | "refunded" | "failed";
    amount: number;
    currency: string;
    events: PaymentEvent[];
}
export interface PaymentEvent {
    type: string;
    timestamp: Date;
    data: Record<string, any>;
}
export interface WebhookProcessResult {
    eventType: string;
    externalId: string;
    processed: boolean;
    action?: "capture" | "void" | "refund" | "update_status";
    data?: Record<string, any>;
}
