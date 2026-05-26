import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { MerchantSearchFilters, RiskEngineConfig, SystemHealthMetrics, TransactionFilters } from "../types/admin.types";
export declare class AdminService {
    private shardRouter;
    private redis;
    constructor(shardRouter: ShardRouter, redis: RedisClient);
    private initializeDefaultFlags;
    private getSystemFlag;
    private setSystemFlag;
    getSystemHealth(): Promise<SystemHealthMetrics>;
    private checkDatabaseHealth;
    private checkQueueHealth;
    private getApiMetrics;
    getEarlyAccessRequests(filters: {
        role?: string;
        country?: string;
        search?: string;
        startDate?: Date;
        endDate?: Date;
        limit?: number;
        offset?: number;
    }): Promise<{
        requests: {
            id: string;
            createdAt: Date;
            message: string | null;
            email: string;
            role: string;
            country: string;
        }[];
        total: number;
        limit: number;
        offset: number;
    }>;
    getEarlyAccessStats(): Promise<{
        total: number;
        last7Days: number;
        last30Days: number;
        byRole: {
            role: string;
            count: number;
        }[];
        byCountry: {
            country: string;
            count: number;
        }[];
    }>;
    exportEarlyAccessRequests(filters?: {
        role?: string;
        country?: string;
        startDate?: Date;
        endDate?: Date;
    }): Promise<{
        headers: string[];
        rows: string[][];
        total: number;
    }>;
    toggleMaintenanceMode(enabled: boolean, adminId: string): Promise<{
        maintenanceMode: boolean;
    }>;
    togglePayments(enabled: boolean, adminId: string): Promise<{
        paymentsEnabled: boolean;
    }>;
    toggleRiskEngine(enabled: boolean, adminId: string): Promise<{
        riskEngineEnabled: boolean;
    }>;
    toggleWebhooks(enabled: boolean, adminId: string): Promise<{
        webhooksEnabled: boolean;
    }>;
    searchMerchants(filters: MerchantSearchFilters): Promise<{
        id: string;
        userId: string;
        email: string | undefined;
        businessName: string;
        businessCountry: import("@shared/generated/prisma").$Enums.SupportedCountry;
        tier: import("@shared/generated/prisma").$Enums.MerchantTier;
        kycStatus: import("@shared/generated/prisma").$Enums.KYCStatus;
        isVerified: boolean;
        isSuspended: boolean;
        suspendedReason: string | null;
        liveBalance: number;
        testBalance: number;
        transactionCount: number;
        paymentIntentCount: number;
        createdAt: Date;
    }[] | null>;
    getMerchantProfile(merchantId: string): Promise<{
        id: string;
        userId: string;
        email: string | undefined;
        isActive: boolean | undefined;
        businessName: string;
        businessCountry: import("@shared/generated/prisma").$Enums.SupportedCountry;
        businessType: string | null;
        tier: import("@shared/generated/prisma").$Enums.MerchantTier;
        kycStatus: import("@shared/generated/prisma").$Enums.KYCStatus;
        isVerified: boolean;
        isSuspended: boolean;
        suspendedAt: Date | null;
        suspendedReason: string | null;
        limitedLive: boolean;
        liveBalance: number;
        testBalance: number;
        heldBalance: number;
        mode: import("@shared/domain/environment/merchant.mode").MerchantMode;
        modeDescription: string;
        webhookUrlTest: string | null;
        webhookUrlLive: string | null;
        webhookVerifiedTest: boolean;
        webhookVerifiedLive: boolean;
        apiKeys: {
            id: string;
            createdAt: Date;
            name: string;
            environment: import("@shared/generated/prisma").$Enums.ApiKeyEnvironment;
            isRevoked: boolean;
            lastUsedAt: Date | null;
        }[];
        stats: {
            totalTransactions: number;
            totalPaymentIntents: number;
            totalRefunds: number;
            totalDisputes: number;
            highRiskTransactions: number;
            blockedTransactions: number;
        };
        createdAt: Date;
        verifiedAt: Date | null;
    }>;
    suspendMerchant(merchantId: string, reason: string, adminId: string): Promise<{
        success: boolean;
        message: string;
    }>;
    unsuspendMerchant(merchantId: string, adminId: string): Promise<{
        success: boolean;
        message: string;
    }>;
    deactivateMerchantOwner(merchantId: string, reason: string, adminId: string): Promise<{
        success: boolean;
        message: string;
    }>;
    reactivateMerchantOwner(merchantId: string, adminId: string): Promise<{
        success: boolean;
        message: string;
    }>;
    flagMerchantHighRisk(merchantId: string, adminId: string, reason: string): Promise<{
        success: boolean;
        message: string;
    }>;
    searchTransactions(filters: TransactionFilters): Promise<{
        transactions: {
            id: string;
            paymentIntentId: string;
            merchantId: string;
            merchantName: string;
            amount: number;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            status: import("@shared/generated/prisma").$Enums.TransactionStatus;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
            riskScore: number | null;
            riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel | null;
            createdAt: Date;
            riskAnalysis: {
                signals: any;
                summary: any;
            };
        }[];
        total: number;
        limit: number;
        offset: number;
    } | null>;
    getTransactionDetails(transactionId: string): Promise<{
        id: string;
        paymentIntentId: string;
        merchantId: string;
        merchantName: string;
        amount: number;
        fee: number;
        netAmount: number;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        status: import("@shared/generated/prisma").$Enums.TransactionStatus;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
        cardLast4: string | null;
        cardBrand: string | null;
        riskScore: number | null;
        riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel | null;
        riskAnalysis: {
            score: number;
            level: import("@shared/generated/prisma").$Enums.RiskLevel;
            signals: any;
            summary: any;
        };
        failureReason: string | null;
        failureCode: string | null;
        ipAddress: string | null;
        userAgent: string | null;
        metadata: import("@shared/generated/prisma/runtime/library").JsonValue;
        webhooks: {
            id: string;
            event: string;
            status: import("@shared/generated/prisma").$Enums.WebhookStatus;
            attempts: number;
            lastAttemptAt: Date | null;
            succeededAt: Date | null;
            errorMessage: string | null;
        }[];
        refunds: {
            id: string;
            createdAt: Date;
            status: import("@shared/generated/prisma").$Enums.RefundStatus;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            reason: string;
            processedAt: Date | null;
            transactionId: string;
            notes: string | null;
        }[];
        dispute: {
            id: string;
            createdAt: Date;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            reason: string;
            transactionId: string;
            resolvedAt: Date | null;
        }[];
        createdAt: Date;
        processedAt: Date | null;
    }>;
    addTransactionNote(transactionId: string, note: string, adminId: string): Promise<{
        success: boolean;
    }>;
    markTransactionFraud(transactionId: string, isFraud: boolean, adminId: string): Promise<{
        success: boolean;
    }>;
    getRiskEngineConfig(): Promise<RiskEngineConfig>;
    updateRiskEngineConfig(config: Partial<RiskEngineConfig>, adminId: string): Promise<{
        enabled: boolean;
        mode: "heuristic" | "ml_v1" | "shadow";
        thresholds: {
            low: number;
            medium: number;
            high: number;
            block: number;
        };
        signals: {
            vpn: boolean;
            deviceMismatch: boolean;
            velocity: boolean;
            amountSpike: boolean;
            locationMismatch: boolean;
        };
    }>;
    getRiskDistribution(days?: number): Promise<{
        low: number;
        medium: number;
        high: number;
        blocked: number;
    } | null>;
    getTopRiskSignals(days?: number): Promise<{
        signal: string;
        count: number;
        avgScore: number;
    }[]>;
    getWebhookStats(merchantId?: string): Promise<{
        total: number;
        pending: number;
        succeeded: number;
        failed: number;
    } | null>;
    retryWebhook(webhookId: string, adminId: string): Promise<{
        success: boolean;
        webhookId: string;
    }>;
    pauseMerchantWebhooks(merchantId: string, adminId: string): Promise<{
        success: boolean;
    }>;
    private cancelPendingWebhooks;
    activateGlobalKillSwitch(reason: string, activatedBy: string): Promise<void>;
    deactivateGlobalKillSwitch(activatedBy: string): Promise<void>;
    getAuditLogs(filters: {
        merchantId?: string;
        userId?: string;
        action?: string;
        startDate?: Date;
        endDate?: Date;
        limit?: number;
        offset?: number;
    }): Promise<{
        logs: {
            id: string;
            createdAt: Date;
            actor: string;
            actorType: string | null;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            userId: string | null;
            merchantId: string | null;
            environment: import("@shared/generated/prisma").$Enums.Environment | null;
            ipAddress: string | null;
            userAgent: string | null;
            resource: string | null;
            resourceId: string | null;
            action: string;
        }[];
        total: number;
        limit: number;
        offset: number;
    } | null>;
    private tryRedisSet;
    private tryRedisGet;
}
