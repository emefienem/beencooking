import { ShardRouter } from "@shared/database/shard-router";
import { RiskLevel } from "@shared/generated/prisma";
import { RedisClient } from "@shared/database/redis";
interface PaymentActorIdentifiers {
    deviceFingerprint?: string;
    ipAddress?: string;
    bankAccountNumber?: string;
    senderName?: string;
    country?: string;
    userAgent?: string;
}
interface ActorMetricsUpdate {
    ipEnriched?: boolean;
    deviceFingerprint?: string;
    ipAddress?: string;
    country?: string;
    userAgent?: string;
    [key: string]: any;
}
export declare class PaymentActorService {
    private shardRouter;
    private redis;
    private cacheService;
    constructor(shardRouter: ShardRouter, redis: RedisClient);
    /**
     * Find or create a PaymentActor with caching
     */
    findOrCreatePaymentActor(identifiers: PaymentActorIdentifiers, shardKey?: string): Promise<{
        id: string;
        isNew: boolean;
    }>;
    /**
     * Update actor last seen asynchronously (fire and forget)
     */
    private updateActorLastSeen;
    /**
     * Update actor identifiers asynchronously
     */
    private updateActorIdentifiers;
    /**
     * Update actor's risk metrics after a transaction
     * Now supports additional metadata updates
     */
    updateActorMetrics(merchantUserId: string, actorId: string, amount: number, riskScore: number, success: boolean, additionalMetrics?: ActorMetricsUpdate): Promise<void>;
    /**
     * Update actor with enrichment data (IP reputation, geolocation, etc.)
     */
    enrichActor(merchantUserId: string, actorId: string, enrichmentData: {
        ipAddress?: string;
        country?: string;
        deviceFingerprint?: string;
        userAgent?: string;
        riskScore?: number;
        riskLevel?: RiskLevel;
        metadata?: Record<string, any>;
    }): Promise<void>;
    /**
     * Update actor's device association confidence
     */
    /** block a payment actor */
    blockActor(actorId: string, reason: string): Promise<void>;
    /** unblock a payment actor */
    unblockActor(actorId: string, reason?: string): Promise<void>;
    /** get actor's payment history for risk analysis */
    getActorHistory(actorId: string): Promise<({
        paymentIntents: {
            merchantId: string;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            subscriptionId: string | null;
            id: string;
            stripePaymentIntentId: string | null;
            paymentActorId: string | null;
            merchantCustomerRef: string | null;
            description: string | null;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            status: import("@shared/generated/prisma").$Enums.PaymentIntentStatus;
            paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod | null;
            paymentType: import("@shared/generated/prisma").$Enums.PaymentType;
            stripeClientSecret: string | null;
            riskSnapshot: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            expiresAt: Date;
            confirmedAt: Date | null;
            processingStartedAt: Date | null;
            capturedAt: Date | null;
            createdAt: Date;
            cancelledAt: Date | null;
            isInitialSubscriptionPayment: boolean;
        }[];
    } & {
        country: string | null;
        id: string;
        createdAt: Date;
        riskScore: number;
        deviceFingerprint: string | null;
        ipAddress: string | null;
        bankAccountHash: string | null;
        senderNameHash: string | null;
        userAgent: string | null;
        totalPaid: import("@shared/generated/prisma/runtime/library").Decimal;
        transactionCount: number;
        riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel;
        firstSeenAt: Date;
        lastSeenAt: Date;
        isBlocked: boolean;
        blockReason: string | null;
        updatedAt: Date;
    }) | null>;
    /** get actor's risk summary */
    getActorRiskSummary(actorId: string): Promise<{
        id: string;
        riskScore: number;
        totalPaid: import("@shared/generated/prisma/runtime/library").Decimal;
        transactionCount: number;
        riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel;
        firstSeenAt: Date;
        lastSeenAt: Date;
        isBlocked: boolean;
        blockReason: string | null;
    } | null>;
    /** hash identifier (bank account, name) consistently */
    private hashIdentifier;
}
export {};
