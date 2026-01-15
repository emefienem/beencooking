import { ShardRouter } from "@shared/database/shard-router";
import { WebhookEvent } from "../types/webhook.types";
import { Environment } from "@shared/generated/prisma";
import { RedisClient } from "@shared/database/redis";
export declare class WebhookService {
    private shardRouter;
    private redis;
    private static shardRouter;
    private static redis;
    constructor(shardRouter: ShardRouter, redis: RedisClient);
    static initialize(shardRouter: ShardRouter, redis?: RedisClient): void;
    private static readonly MAX_ATTEMPTS;
    private static RETRY_DELAYS;
    static readonly EVENTS: {
        PAYMENT_INTENT_CREATED: string;
        PAYMENT_SUCCEEDED: string;
        PAYMENT_FAILED: string;
        PAYMENT_CANCELLED: string;
        DISPUTED_OPEN: string;
        DISPUTED_WON: string;
        DISPUTED_LOST: string;
        REFUND_CREATED: string;
    };
    static sendWebhook(event: WebhookEvent, environment: Environment): Promise<void>;
    private static deliverWebhook;
    static processRetries(): Promise<void>;
    static getWebhookStatus(webhookId: string, userId: string): Promise<{
        environment: import("@shared/generated/prisma").$Enums.Environment;
        id: string;
        merchantId: string;
        createdAt: Date;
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
    static getMerchantWebhooks(merchantId: string, userId: string, limit?: number): Promise<{
        environment: import("@shared/generated/prisma").$Enums.Environment;
        id: string;
        merchantId: string;
        createdAt: Date;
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
    static retryWebhook(webhookId: string, userId: string): Promise<void>;
    static sendPaymentSucceeded(transactionId: string, environment: Environment): Promise<void>;
    static sendPaymentFailed(transactionId: string, environment: Environment): Promise<void>;
    static sendRefundCreated(refundId: string, environment: Environment): Promise<void>;
    static handleInboundWebhook({ headers, body, rawBody, }: {
        headers: Record<string, any>;
        body: any;
        rawBody?: Buffer;
    }): Promise<void>;
}
//# sourceMappingURL=webhook.service.d.ts.map