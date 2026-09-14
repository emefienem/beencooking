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
            id: string;
            status: import("@shared/generated/prisma").$Enums.PaymentIntentStatus;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            merchantId: string;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            createdAt: Date;
            paymentActorId: string | null;
            productId: string | null;
            productPriceId: string | null;
            description: string | null;
            paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod | null;
            merchantCustomerRef: string | null;
            paymentType: import("@shared/generated/prisma").$Enums.PaymentType;
            subscriptionId: string | null;
            isInitialSubscriptionPayment: boolean;
            stripePaymentIntentId: string | null;
            stripeClientSecret: string | null;
            adyenPspReference: string | null;
            riskSnapshot: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            expiresAt: Date;
            confirmedAt: Date | null;
            processingStartedAt: Date | null;
            capturedAt: Date | null;
            cancelledAt: Date | null;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        riskScore: number;
        riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel;
        ipAddress: string | null;
        userAgent: string | null;
        deviceFingerprint: string | null;
        bankAccountHash: string | null;
        senderNameHash: string | null;
        country: string | null;
        totalPaid: import("@shared/generated/prisma/runtime/library").Decimal;
        transactionCount: number;
        firstSeenAt: Date;
        lastSeenAt: Date;
        isBlocked: boolean;
        blockReason: string | null;
    }) | null>;
    /** get actor's risk summary */
    getActorRiskSummary(actorId: string): Promise<{
        id: string;
        riskScore: number;
        riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel;
        totalPaid: import("@shared/generated/prisma/runtime/library").Decimal;
        transactionCount: number;
        firstSeenAt: Date;
        lastSeenAt: Date;
        isBlocked: boolean;
        blockReason: string | null;
    } | null>;
    /** hash identifier (bank account, name) consistently */
    private hashIdentifier;
}
export {};
