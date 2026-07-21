import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { RefundPaymentInput } from "../types/payment.types";
export declare class RefundService {
    private shardRouter;
    private redis;
    private kafka;
    private cacheService;
    constructor(shardRouter: ShardRouter, redis: RedisClient, kafka: KafkaProducer);
    /** get balance for specific environment */
    private getBalanceField;
    createRefund(input: RefundPaymentInput, pathEnvironment: "test" | "live"): Promise<{
        refund: {
            id: string;
            merchantId: string;
            amount: Decimal;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.RefundStatus;
            createdAt: Date;
            processedAt: Date | null;
            transactionId: string;
            reason: string;
            notes: string | null;
        };
        refundAmount: number;
    }>;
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
}
