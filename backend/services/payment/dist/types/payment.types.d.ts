import { BillingInterval, Currency, Environment, MerchantTier, PaymentIntentStatus, PaymentMethod, PaymentType, RiskLevel, SubscriptionStatus, Transaction, TransactionStatus } from "@shared/generated/prisma";
import { Decimal, JsonValue } from "@shared/generated/prisma/runtime/library";
export interface CreatePaymentIntentInput {
    merchantId: string;
    amount: number;
    description?: string;
    currency?: Currency;
    invoiceId?: string;
    isInitialSubscriptionPayment?: boolean;
    metadata?: Record<string, any>;
    ipAddress?: string;
    deviceFingerprint?: string;
    bankAccountNumber?: string;
    senderName?: string;
    userAgent?: string;
    merchantCustomerRef?: string;
    paymentType?: PaymentType;
    subscriptionId?: string;
    productPriceId?: string;
}
export interface ConfirmPaymentInput {
    paymentIntentId: string;
    paymentMethod: PaymentMethod;
    cardLast4?: string;
    cardBrand?: string;
    ipAddress?: string;
    userAgent?: string;
}
export type PublicPaymentIntentDTO = {
    id: string;
    amount: number;
    currency: string;
    status: PaymentIntentStatus;
    description?: string | null;
    paymentType: PaymentType;
    isInitialSubscriptionPayment: boolean;
    expiresAt?: Date | null;
    merchant: {
        businessName: string;
    };
    riskAnalysis: {
        score?: number;
        level?: RiskLevel;
    };
    subscription?: {
        id: string;
        amount: number;
        currency: Currency;
        interval: BillingInterval;
        status: SubscriptionStatus;
        nextBillingDate: string | Date;
        trialStartDate?: string | Date | null;
        trialEndDate?: string | Date | null;
        plan?: {
            id: string;
            name: string;
            description?: string | null;
            amount: number;
            currency: Currency;
            interval: BillingInterval;
            setupFee?: number | null;
            trialPeriodDays?: number | null;
            features: string[];
        } | null;
    } | null;
};
export type MerchantPaymentIntentDTO = {
    id: string;
    amount: number;
    currency: string;
    status: PaymentIntentStatus;
    description?: string | null;
    environment: Environment;
    createdAt: Date;
    merchantId: string;
    transaction?: Transaction | null;
    riskScore?: {
        score: number;
        level: RiskLevel;
        rulesTriggered: string[];
        recommendation: string;
        signals: JsonValue;
    } | null;
};
export declare enum PaymentFailureCode {
    INSUFFICIENT_FUNDS = "insufficient_funds",
    CARD_DECLINED = "card_declined",
    INVALID_CARD = "invalid_card",
    EXPIRED_CARD = "expired_card",
    NETWORK_ERROR = "network_error",
    FRAUD_SUSPECTED = "fraud_suspected",
    RISK_BLOCKED = "risk_blocked",
    GATEWAY_ERROR = "gateway_error"
}
export type SimulationOutcome = "success" | "fail";
export interface PaymentSimulation {
    outcome: SimulationOutcome;
    failureCode?: PaymentFailureCode;
}
export interface RefundPaymentInput {
    transactionId: string;
    amount?: number;
    reason: string;
    notes?: string;
}
export interface CreateDisputeInput {
    transactionId: string;
    amount?: number;
    reason: string;
}
export interface Dispute {
    id: string;
    transactionId: string;
    merchantId: string;
    amount: number;
    reason: string;
    environment: "TEST" | "LIVE";
    status: "OPEN" | "WON" | "LOST";
    createdAt: Date;
    resolvedAt?: Date | null;
    transaction?: {
        id: string;
        amount: number;
        refundedAmount: number;
        status: string;
    };
    merchant?: {
        id: string;
        userId: string;
    };
}
export interface PaymentIntentWithMerchant {
    id: string;
    merchant_id: string;
    customer_id: string | null;
    amount: Decimal;
    currency: string;
    status: TransactionStatus;
    expires_at: Date;
    risk_score?: number;
    risk_level: RiskLevel | null;
    merchant_balance?: Decimal;
    merchant_verified: boolean;
    merchant_tier: MerchantTier;
}
export interface TransactionDailyStats {
    date: Date;
    transaction_count: number;
    total_amount: Decimal;
    net_amount: Decimal;
    avg_risk_score: number | null;
}
export type PaymentFinalizationOutcome = "SUCCEEDED" | "FAILED" | "CANCELED";
