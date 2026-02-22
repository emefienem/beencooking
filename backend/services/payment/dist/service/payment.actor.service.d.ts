import { ShardRouter } from "@shared/database/shard-router";
interface PaymentActorIdentifiers {
    deviceFingerprint?: string;
    ipAddress?: string;
    bankAccountNumber?: string;
    senderName?: string;
    country?: string;
    userAgent?: string;
}
export declare class PaymentActorService {
    private shardRouter;
    constructor(shardRouter: ShardRouter);
    /**
     * Find or create a PaymentActor based on identity signals.
     * This is the KEY function for anonymous payment handling.
     */
    findOrCreatePaymentActor(identifiers: PaymentActorIdentifiers, shardKey?: string): Promise<{
        id: string;
        isNew: boolean;
    }>;
    /** update actor's risk metrics after a transaction */
    updateActorMetrics(merchantUserId: string, actorId: string, amount: number, riskScore: number, success: boolean): Promise<void>;
    /** block a payment actor (e.g., after fraud detection) */
    blockActor(actorId: string, reason: string): Promise<void>;
    /** get actor's payment history for risk analysis */
    getActorHistory(actorId: string): Promise<({
        paymentIntents: {
            id: string;
            merchantCustomerRef: string | null;
            amount: import("@shared/generated/prisma/runtime/library").Decimal;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            description: string | null;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.PaymentIntentStatus;
            paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod | null;
            expiresAt: Date;
            confirmedAt: Date | null;
            processingStartedAt: Date | null;
            capturedAt: Date | null;
            createdAt: Date;
            cancelledAt: Date | null;
            merchantId: string;
            paymentActorId: string | null;
        }[];
    } & {
        id: string;
        createdAt: Date;
        riskScore: number;
        updatedAt: Date;
        deviceFingerprint: string | null;
        ipAddress: string | null;
        bankAccountHash: string | null;
        senderNameHash: string | null;
        country: string | null;
        userAgent: string | null;
        totalPaid: import("@shared/generated/prisma/runtime/library").Decimal;
        transactionCount: number;
        riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel;
        firstSeenAt: Date;
        lastSeenAt: Date;
        isBlocked: boolean;
        blockReason: string | null;
    }) | null>;
    /** hash identifier (bank account, name) consistently */
    private hashIdentifier;
}
export {};
