import { Decimal } from "@prisma/client/runtime/library";
import { Environment, WebhookStatus } from "@shared/generated/prisma";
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
export interface WebhookEvent {
    event: string;
    data: any;
    merchantId: string;
    transactionId?: string;
}
export interface WebhookUpdateData {
    status: WebhookStatus;
    attempts: number;
    lastAttemptAt: Date;
    nextRetryAt?: Date;
    errorMessage: string;
}
//# sourceMappingURL=index.types.d.ts.map