import { Decimal } from "@prisma/client/runtime/library";
import { Environment, PaymentEventSource, PaymentEventType } from "../generated/prisma";
export interface VelocityLimit {
    maxDailyVolume: Decimal;
    maxMonthlyVolume: Decimal;
    maxDailyCount: number;
    maxMonthlyCount: number;
}
export interface VelocityCheckResult {
    allowed: boolean;
    reason?: string;
    details?: {
        dailyVolume?: number;
        monthlyVolume?: number;
        dailyCount?: number;
        monthlyCount?: number;
        maxDailyVolume?: number;
        maxMonthlyVolume?: number;
        maxDailyCount?: number;
        maxMonthlyCount?: number;
        environment?: Environment;
    };
}
export interface TransactionDailyStats {
    date: Date;
    transaction_count: number;
    total_amount: Decimal;
    net_amount: Decimal;
    avg_risk_score: number | null;
}
export interface PaymentEventInput {
    paymentIntentId?: string;
    transactionId?: string;
    merchantId: string;
    correlationId?: string;
    requestId?: string;
    type: PaymentEventType;
    source: PaymentEventSource;
    status?: string;
    message?: string;
    provider?: string;
    providerRequestId?: string;
    providerEventId?: string;
    metadata?: Record<string, unknown>;
    occurredAt?: Date;
}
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
export interface CreateDisputeInput {
    transactionId: string;
    amount?: number;
    reason: string;
}
//# sourceMappingURL=index.types.d.ts.map