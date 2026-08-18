import { Environment } from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
import Stripe from "stripe";
import { StripeService } from "@shared/domain/payments/stripe.service";
export declare class InsufficientBalanceError extends Error {
}
export declare class PayoutOnboardingIncompleteError extends Error {
}
export declare class PayoutService {
    private shardRouter;
    private redis;
    private kafka;
    private stripeService;
    private eventService;
    private readonly liveGateway;
    private readonly testGateway;
    constructor(shardRouter: ShardRouter, redis: RedisClient, kafka: KafkaProducer, stripeService: StripeService, eventService: PaymentEventService);
    private getGateway;
    private getBalanceField;
    private payoutLockKey;
    private withRenewableLock;
    private toDecimal;
    initiatePayout(userId: string, merchantId: string, input: {
        amount: number | string;
        environment: Environment;
    }): Promise<{
        id: `${string}-${string}-${string}-${string}-${string}`;
        status: "SUCCEEDED";
        amount: string;
    } | {
        id: `${string}-${string}-${string}-${string}-${string}`;
        status: "TRANSFERRED";
        amount: string;
    } | {
        id: `${string}-${string}-${string}-${string}-${string}`;
        status: "PAYOUT_PROCESSING";
        amount: string;
    }>;
    private reverseHold;
    finalizePayoutFromWebhook(stripeEventId: string, stripePayout: Stripe.Payout, connectedAccountId: string): Promise<void>;
    getPayouts(userId: string, merchantId: string, pathEnvironment: "test" | "live"): Promise<{
        id: string;
        status: import("@shared/generated/prisma").$Enums.PayoutStatus;
        amount: Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        failureReason: string | null;
        initiatedAt: Date;
        completedAt: Date | null;
    }[]>;
    private publishPayoutEvent;
    /**
     * Finds payouts stuck in a non-terminal state for longer than the given
     * threshold and asks Stripe directly what actually happened, rather than
     * waiting indefinitely for a webhook that may have been lost, delayed,
     * or never sent because the process crashed before the API call
     * completed. Call this from a scheduled job (cron/BullMQ/whatever your
     * infra uses) — e.g. every 2–5 minutes.
     */
    reconcileStuckPayouts(olderThanMinutes?: number): Promise<{
        reconciled: number;
        stillPending: number;
    }>;
    private reconcileOne;
    retryTransferredPayouts(): Promise<{
        attempted: number;
        succeeded: number;
    }>;
}
