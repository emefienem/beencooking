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
//# sourceMappingURL=index.types.d.ts.map