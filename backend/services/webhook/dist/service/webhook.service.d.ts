import { ShardRouter } from "@shared/database/shard-router";
import { WebhookEvent } from "../types";
import { Environment } from "@shared/generated/prisma";
import { RedisClient } from "@shared/database/redis";
export declare class WebhookService {
    private shardRouter;
    private redis;
    private eventService;
    constructor(shardRouter: ShardRouter, redis: RedisClient);
    private readonly MAX_ATTEMPTS;
    private RETRY_DELAYS;
    readonly EVENTS: {
        PAYMENT_INTENT_CREATED: string;
        PAYMENT_SUCCEEDED: string;
        PAYMENT_FAILED: string;
        PAYMENT_CANCELLED: string;
        DISPUTED_OPEN: string;
        DISPUTED_WON: string;
        DISPUTED_LOST: string;
        REFUND_CREATED: string;
    };
    sendWebhook(event: WebhookEvent, environment: Environment): Promise<void>;
    private deliverWebhook;
    processRetries(): Promise<void>;
    getWebhookStatus(webhookId: string, userId: string): Promise<{
        id: string;
        createdAt: Date;
        merchantId: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        transactionId: string | null;
        event: string;
        payload: import("@shared/generated/prisma/runtime/library").JsonValue;
        status: import("@shared/generated/prisma").$Enums.WebhookStatus;
        attempts: number;
        maxAttempts: number;
        lastAttemptAt: Date | null;
        nextRetryAt: Date | null;
        succeededAt: Date | null;
        response: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        errorMessage: string | null;
    } | null>;
    getMerchantWebhooks(merchantId: string, userId: string, limit?: number): Promise<{
        id: string;
        createdAt: Date;
        merchantId: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        transactionId: string | null;
        event: string;
        payload: import("@shared/generated/prisma/runtime/library").JsonValue;
        status: import("@shared/generated/prisma").$Enums.WebhookStatus;
        attempts: number;
        maxAttempts: number;
        lastAttemptAt: Date | null;
        nextRetryAt: Date | null;
        succeededAt: Date | null;
        response: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        errorMessage: string | null;
    }[]>;
    retryWebhook(webhookId: string, userId: string): Promise<void>;
    sendPaymentSucceeded(transactionId: string, environment: Environment): Promise<void>;
    sendPaymentFailed(transactionId: string, environment: Environment): Promise<void>;
    sendRefundCreated(refundId: string, environment: Environment): Promise<void>;
    handleInboundWebhook({ headers, body, rawBody, }: {
        headers: Record<string, any>;
        body: any;
        rawBody?: Buffer;
    }): Promise<void>;
}
