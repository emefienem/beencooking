import { PaymentProvider } from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { RefundPaymentInput } from "../types/payment.types";
import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
import { PaymentProviderRegistry } from "@shared/domain/payments/providers/payment-provider.registry";
export declare class RefundService {
    private shardRouter;
    private redis;
    private kafka;
    private providerRegistry;
    private eventService;
    private cacheService;
    constructor(shardRouter: ShardRouter, redis: RedisClient, kafka: KafkaProducer, providerRegistry: PaymentProviderRegistry, eventService: PaymentEventService);
    private getBalanceField;
    /** TEST environment never touches a real provider — same behavior as the
     *  old SimulatedRefundGateway: instant, always successful. */
    private simulateTestRefund;
    createRefund(input: RefundPaymentInput, pathEnvironment: "test" | "live"): Promise<{
        refund: {
            id: string;
            merchantId: string;
            amount: Decimal;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.RefundStatus;
            createdAt: Date;
            transactionId: string;
            reason: string;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            notes: string | null;
            processedAt: Date | null;
            providerRefundId: string | null;
            stripeRefundId: string | null;
        };
        refundAmount: number;
        status: "PENDING" | "SUCCEEDED";
        provider: import("@shared/generated/prisma").$Enums.PaymentProvider;
    }>;
    /**
     * Generic finalize — settles a refund left PENDING by createRefund(),
     * regardless of which provider it went through. Called from:
     *  - Stripe webhook on `refund.updated`
     *  - Adyen webhook on a REFUND notification item
     * Both map their provider-specific payload down to (provider,
     * providerRefundId, succeeded) before calling this.
     */
    finalizeRefund(params: {
        provider: PaymentProvider;
        providerRefundId: string;
        succeeded: boolean;
        providerEventId?: string;
    }): Promise<void>;
    private publishRefundCreatedEvent;
    getRefunds(merchantId: string, userId: string, pathEnvironment: "test" | "live", filters?: {
        status?: string;
        transactionId?: string;
        startDate?: string;
        endDate?: string;
        limit?: number;
        offset?: number;
    }): Promise<{
        refunds: {
            id: string;
            transactionId: string;
            amount: number;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            status: import("@shared/generated/prisma").$Enums.RefundStatus;
            reason: string;
            notes: string | null;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
            providerRefundId: string | null;
            createdAt: Date;
            processedAt: Date | null;
            transaction: {
                id: string;
                amount: number;
                status: import("@shared/generated/prisma").$Enums.TransactionStatus;
            };
        }[];
        total: number;
        limit: number;
        offset: number;
    }>;
    getRefundById(refundId: string, merchantId: string, userId: string, pathEnvironment: "test" | "live"): Promise<{
        id: string;
        transactionId: string;
        amount: number;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        status: import("@shared/generated/prisma").$Enums.RefundStatus;
        reason: string;
        notes: string | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        provider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
        providerRefundId: string | null;
        createdAt: Date;
        processedAt: Date | null;
        transaction: {
            id: string;
            amount: number;
            status: import("@shared/generated/prisma").$Enums.TransactionStatus;
            paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
            createdAt: Date;
        };
    }>;
    reconcileStuckRefunds(olderThanMinutes?: number): Promise<{
        reconciled: number;
        stillPending: number;
        adyenUnresolvable: number;
    }>;
}
