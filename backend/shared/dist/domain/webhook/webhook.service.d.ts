import { ShardRouter } from "@shared/database/shard-router";
import { WebhookEvent } from "../../types/index.types";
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
        id: string;
        merchantId: string;
        transactionId: string | null;
        event: string;
        payload: import("@shared/generated/prisma/runtime/library").JsonValue;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.WebhookStatus;
        attempts: number;
        maxAttempts: number;
        lastAttemptAt: Date | null;
        nextRetryAt: Date | null;
        succeededAt: Date | null;
        response: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        errorMessage: string | null;
        createdAt: Date;
    } | null>;
    static getMerchantWebhooks(merchantId: string, userId: string, limit?: number): Promise<{
        id: string;
        merchantId: string;
        transactionId: string | null;
        event: string;
        payload: import("@shared/generated/prisma/runtime/library").JsonValue;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.WebhookStatus;
        attempts: number;
        maxAttempts: number;
        lastAttemptAt: Date | null;
        nextRetryAt: Date | null;
        succeededAt: Date | null;
        response: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        errorMessage: string | null;
        createdAt: Date;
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