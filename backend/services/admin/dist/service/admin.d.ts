import { PaymentProvider } from "@shared/generated/prisma";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { MerchantSearchFilters, RiskEngineConfig, SystemHealthMetrics, TransactionFilters } from "../types/admin.types";
import { DisputeService } from "@shared/domain/payments/dispute.service";
import { PaymentProviderRegistry } from "@shared/domain/payments/providers/payment-provider.registry";
export declare class AdminService {
    private shardRouter;
    private redis;
    private disputeService;
    private providerRegistry;
    constructor(shardRouter: ShardRouter, redis: RedisClient, disputeService: DisputeService, providerRegistry: PaymentProviderRegistry);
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
            message: string | null;
            id: string;
            email: string;
            companyName: string | null;
            role: string;
            industry: string | null;
            country: string;
            currentPaymentProvider: string | null;
            biggestPaymentChallenge: string | null;
            monthlyPaymentVolume: string | null;
            createdAt: Date;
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
    getProviderStatus(): Promise<{
        provider: PaymentProvider;
        enabled: boolean;
        registered: boolean;
    }[]>;
    toggleProvider(provider: PaymentProvider, enabled: boolean, adminId: string): Promise<{
        provider: import("@shared/generated/prisma").$Enums.PaymentProvider;
        enabled: boolean;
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
    }[]>;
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
        flaggedReason: string | null;
        flaggedBy: string | null;
        flaggedAt: Date | null;
        payoutsHeld: boolean;
        payoutsHeldReason: string | null;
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
    flagMerchantHighRisk(merchantId: string, adminId: string, reason: string, holdPayouts?: boolean): Promise<{
        success: boolean;
        message: string;
    }>;
    unflagMerchantHighRisk(merchantId: string, adminId: string, reason: string, releasePayouts?: boolean): Promise<{
        success: boolean;
        message: string;
    }>;
    setMerchantPayoutHold(merchantId: string, adminId: string, held: boolean, reason?: string): Promise<{
        success: boolean;
        payoutsHeld: boolean;
    }>;
    getDisputeQueue(filters: {
        status?: "OPEN" | "RESPONSE_SUBMITTED" | "UNDER_REVIEW";
        environment?: "LIVE" | "TEST";
        limit?: number;
        offset?: number;
    }): Promise<{
        data: ({
            merchant: {
                id: string;
                businessName: string;
            };
            transaction: {
                id: string;
                amount: import("@shared/generated/prisma/runtime/library").Decimal;
                currency: import("@shared/generated/prisma").$Enums.Currency;
            };
        } & {
            id: string;
            createdAt: Date;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            transactionId: string;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            reason: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            stripeDisputeId: string | null;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            providerDisputeId: string | null;
            merchantResponse: string | null;
            evidenceIds: string[];
            respondedAt: Date | null;
            reviewStartedAt: Date | null;
            reviewStartedBy: string | null;
            resolvedAt: Date | null;
        })[];
        total: number;
        limit: number;
        offset: number;
    }>;
    getDisputeDetails(disputeId: string): Promise<{
        merchant: {
            id: string;
            userId: string;
            businessName: string;
        };
        transaction: {
            id: string;
            createdAt: Date;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel | null;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            status: import("@shared/generated/prisma").$Enums.TransactionStatus;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            paymentIntentId: string;
            paymentActorId: string | null;
            fee: import("@shared/generated/prisma/runtime/library").Decimal;
            netAmount: import("@shared/generated/prisma/runtime/library").Decimal;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            refundedAmount: import("@shared/generated/prisma/runtime/library").Decimal;
            originalAmount: import("@shared/generated/prisma/runtime/library").Decimal | null;
            originalCurrency: import("@shared/generated/prisma").$Enums.Currency | null;
            exchangeRate: import("@shared/generated/prisma/runtime/library").Decimal | null;
            paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
            paymentType: import("@shared/generated/prisma").$Enums.PaymentType;
            cardLast4: string | null;
            cardBrand: string | null;
            cardToken: string | null;
            senderBankName: string | null;
            senderAccountMasked: string | null;
            isFraud: boolean | null;
            fraudLabeledAt: Date | null;
            fraudLabeledBy: string | null;
            riskScore: number | null;
            failureReason: string | null;
            failureCode: string | null;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            ipAddress: string | null;
            userAgent: string | null;
            processedAt: Date | null;
            stripeChargeId: string | null;
            providerChargeId: string | null;
        };
    } & {
        id: string;
        createdAt: Date;
        merchantId: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        transactionId: string;
        amount: import("@shared/generated/prisma/runtime/library").Decimal;
        reason: string;
        status: import("@shared/generated/prisma").$Enums.DisputeStatus;
        stripeDisputeId: string | null;
        provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
        providerDisputeId: string | null;
        merchantResponse: string | null;
        evidenceIds: string[];
        respondedAt: Date | null;
        reviewStartedAt: Date | null;
        reviewStartedBy: string | null;
        resolvedAt: Date | null;
    }>;
    startDisputeReview(disputeId: string, adminId: string): Promise<{
        data: {
            id: string;
            createdAt: Date;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            merchantId: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            resolvedAt: Date | null;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            transactionId: string;
            reason: string;
            stripeDisputeId: string | null;
            providerDisputeId: string | null;
            merchantResponse: string | null;
            evidenceIds: string[];
            respondedAt: Date | null;
            reviewStartedAt: Date | null;
            reviewStartedBy: string | null;
        };
        message: string;
    }>;
    resolveDispute(disputeId: string, outcome: "MERCHANT_WON" | "CUSTOMER_WON", adminId: string): Promise<{
        data: {
            merchant: {
                userId: string;
            };
            transaction: {
                id: string;
                createdAt: Date;
                riskScore: number | null;
                ipAddress: string | null;
                userAgent: string | null;
                environment: import("@shared/generated/prisma").$Enums.Environment;
                merchantId: string;
                metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
                status: import("@shared/generated/prisma").$Enums.TransactionStatus;
                paymentIntentId: string;
                paymentActorId: string | null;
                amount: import("@shared/generated/prisma/runtime/library").Decimal;
                fee: import("@shared/generated/prisma/runtime/library").Decimal;
                netAmount: import("@shared/generated/prisma/runtime/library").Decimal;
                currency: import("@shared/generated/prisma").$Enums.Currency;
                refundedAmount: import("@shared/generated/prisma/runtime/library").Decimal;
                originalAmount: import("@shared/generated/prisma/runtime/library").Decimal | null;
                originalCurrency: import("@shared/generated/prisma").$Enums.Currency | null;
                exchangeRate: import("@shared/generated/prisma/runtime/library").Decimal | null;
                paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
                paymentType: import("@shared/generated/prisma").$Enums.PaymentType;
                cardLast4: string | null;
                cardBrand: string | null;
                cardToken: string | null;
                senderBankName: string | null;
                senderAccountMasked: string | null;
                isFraud: boolean | null;
                fraudLabeledAt: Date | null;
                fraudLabeledBy: string | null;
                riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel | null;
                failureReason: string | null;
                failureCode: string | null;
                processedAt: Date | null;
                stripeChargeId: string | null;
                provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
                providerChargeId: string | null;
            };
        } & {
            id: string;
            createdAt: Date;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            merchantId: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            resolvedAt: Date | null;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            transactionId: string;
            reason: string;
            stripeDisputeId: string | null;
            providerDisputeId: string | null;
            merchantResponse: string | null;
            evidenceIds: string[];
            respondedAt: Date | null;
            reviewStartedAt: Date | null;
            reviewStartedBy: string | null;
        };
        message: string;
        alreadyResolved: true;
    } | {
        data: {
            id: string;
            createdAt: Date;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            merchantId: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            resolvedAt: Date | null;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            transactionId: string;
            reason: string;
            stripeDisputeId: string | null;
            providerDisputeId: string | null;
            merchantResponse: string | null;
            evidenceIds: string[];
            respondedAt: Date | null;
            reviewStartedAt: Date | null;
            reviewStartedBy: string | null;
        };
        message: string;
        alreadyResolved: false;
    }>;
    getComplianceOverview(): Promise<{
        totalMerchants: number;
        restrictedMerchants: number;
        suspendedMerchants: number;
        payoutsHeldCount: number;
        recentlyFlagged: number;
        merchantsWithOpenDisputes: number;
        merchantsWithChargebacks: number;
    }>;
    getRestrictedMerchants(filters: {
        limit?: number;
        offset?: number;
    }): Promise<{
        merchants: {
            merchantId: string;
            businessName: string;
            businessCountry: import("@shared/generated/prisma").$Enums.SupportedCountry;
            flaggedReason: string | null;
            flaggedBy: string | null;
            flaggedAt: Date | null;
            payoutsHeld: boolean;
            transactionsToday: number;
            volumeToday: number;
            successfulTransactions: number;
            totalDisputes: number;
            openDisputes: number;
            merchantWonDisputes: number;
            customerWonDisputes: number;
            disputeRate: number;
            chargebackRate: number;
        }[];
        total: number;
        limit: number;
        offset: number;
    }>;
    approveKYC(merchantId: string, adminId: string, limitedLive: boolean, reviewNotes?: string): Promise<{
        success: boolean;
        message: string;
        mode: string;
    }>;
    rejectKYC(merchantId: string, adminId: string, reason: string): Promise<{
        success: boolean;
        message: string;
    }>;
    revokeKYC(merchantId: string, adminId: string, reason: string): Promise<{
        success: boolean;
        message: string;
    }>;
    getKYCQueue(filters: {
        limit?: number;
        offset?: number;
    }): Promise<{
        requests: {
            merchantId: string;
            businessName: string;
            businessCountry: import("@shared/generated/prisma").$Enums.SupportedCountry;
            submissionId: string;
            submittedAt: Date;
        }[];
        total: number;
        limit: number;
        offset: number;
    }>;
    getKYCSubmissionDetails(merchantId: string): Promise<{
        merchantId: string;
        businessName: string;
        businessCountry: import("@shared/generated/prisma").$Enums.SupportedCountry;
        kycStatus: import("@shared/generated/prisma").$Enums.KYCStatus;
        submission: {
            id: string;
            businessRegistrationNumber: string;
            businessType: string;
            businessAddress: any;
            ownerFirstName: string;
            ownerLastName: string;
            ownerEmail: string;
            ownerPhone: string;
            ownerDateOfBirth: Date;
            ownerIdNumber: string;
            documents: any;
            bankAccount: any;
            website: string | null;
            monthlyVolume: number | null;
            averageTransactionSize: number | null;
            businessDescription: string;
            status: import("@shared/generated/prisma").$Enums.KYCSubmissionStatus;
            submittedAt: Date;
            reviewedAt: Date | null;
            reviewedBy: string | null;
            reviewNotes: string | null;
        };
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
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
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
    }>;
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
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            transactionId: string;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            reason: string;
            status: import("@shared/generated/prisma").$Enums.RefundStatus;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            processedAt: Date | null;
            notes: string | null;
            providerRefundId: string | null;
            stripeRefundId: string | null;
        }[];
        dispute: {
            id: string;
            createdAt: Date;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            transactionId: string;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            reason: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            stripeDisputeId: string | null;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            providerDisputeId: string | null;
            merchantResponse: string | null;
            evidenceIds: string[];
            respondedAt: Date | null;
            reviewStartedAt: Date | null;
            reviewStartedBy: string | null;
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
    }>;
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
    }>;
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
            userId: string | null;
            merchantId: string | null;
            environment: import("@shared/generated/prisma").$Enums.Environment | null;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            ipAddress: string | null;
            userAgent: string | null;
            actor: string;
            actorType: string | null;
            action: string;
            resource: string | null;
            resourceId: string | null;
        }[];
        total: number;
        limit: number;
        offset: number;
    }>;
    getPlatformRevenue(filters: {
        environment?: "LIVE" | "TEST";
        startDate?: Date;
        endDate?: Date;
    }): Promise<{
        totalGross: number;
        totalFeeRevenue: number;
        totalNet: number;
        entryCount: number;
        shardsQueried: number;
        shardsFailed: number;
        partial: boolean;
    }>;
    getAdyenEmergencyRefunds(filters: {
        limit?: number;
        offset?: number;
    }): Promise<{
        rows: ({
            merchant: {
                businessName: string;
            };
        } & {
            id: string;
            createdAt: Date;
            merchantId: string;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            paymentIntentId: string;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            failureReason: string | null;
            providerRefundId: string | null;
            pspReference: string;
            refundSuccess: boolean;
        })[];
        total: number;
        limit: number;
        offset: number;
    }>;
    getStuckProviderRefunds(filters: {
        provider?: PaymentProvider;
        olderThanMinutes?: number;
        limit?: number;
    }): Promise<{
        refunds: ({
            merchant: {
                businessName: string;
            };
        } & {
            id: string;
            createdAt: Date;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            transactionId: string;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            reason: string;
            status: import("@shared/generated/prisma").$Enums.RefundStatus;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            processedAt: Date | null;
            notes: string | null;
            providerRefundId: string | null;
            stripeRefundId: string | null;
        })[];
        total: number;
    }>;
    private tryRedisSet;
    private tryRedisGet;
    private safeParse;
    private maskBankAccount;
}
