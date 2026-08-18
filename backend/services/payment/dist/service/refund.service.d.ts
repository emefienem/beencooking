import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { RefundPaymentInput } from "../types/payment.types";
import { StripeService } from "@shared/domain/payments/stripe.service";
import Stripe from "stripe";
import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
export declare class RefundService {
    private shardRouter;
    private redis;
    private kafka;
    private stripeService;
    private eventService;
    private cacheService;
    private readonly liveGateway;
    private readonly testGateway;
    constructor(shardRouter: ShardRouter, redis: RedisClient, kafka: KafkaProducer, stripeService: StripeService, eventService: PaymentEventService);
    private getBalanceField;
    private getGateway;
    createRefund(input: RefundPaymentInput, pathEnvironment: "test" | "live"): Promise<{
        refund: {
            id: string;
            status: import("@shared/generated/prisma").$Enums.RefundStatus;
            amount: Decimal;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            createdAt: Date;
            transactionId: string;
            processedAt: Date | null;
            reason: string;
            notes: string | null;
            stripeRefundId: string | null;
        };
        refundAmount: number;
        status: "SUCCEEDED" | "PENDING";
    }>;
    /**
     * Called from the Stripe webhook on `refund.updated` — settles a refund
     * that was left PENDING by createRefund(). Safe to call twice: the
     * conditional updateMany means a second delivery of the same event is a
     * no-op.
     */
    finalizeRefund(stripeRefund: Stripe.Refund): Promise<void>;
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
            stripeRefundId: string | null;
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
        stripeRefundId: string | null;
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
