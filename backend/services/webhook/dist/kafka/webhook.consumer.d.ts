import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { WebhookService } from "../service/webhook.service";
export declare class WebhookEventConsumer {
    private shardRouter;
    private redisClient;
    private webhookService;
    private kafka;
    private consumer;
    private connected;
    constructor(shardRouter: ShardRouter, redisClient: RedisClient, webhookService: WebhookService);
    connect(): Promise<boolean>;
    disconnect(): Promise<void>;
    subscribeToEvents(): Promise<void>;
    private handleMessage;
    private routeEvent;
    private getEnvironment;
    private handlePaymentIntentCreated;
    private handlePaymentIntentFinalized;
    private handlePaymentSucceeded;
    private handlePaymentFailed;
    private handlePaymentCancelled;
    private handleRefundCreated;
    private handleDisputeCreated;
    private handleDisputeResolved;
    private handlePayoutSucceeded;
    private handlePayoutFailed;
}
