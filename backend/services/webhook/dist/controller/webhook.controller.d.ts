import { Router } from "express";
import { WebhookConfigService } from "../service/webhook.config.service";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
export declare class WebhookController {
    private readonly webhookConfigService;
    private shardRouter;
    private redisClient;
    router: Router;
    private webhookService;
    constructor(webhookConfigService: WebhookConfigService, shardRouter: ShardRouter, redisClient: RedisClient);
    private initializeRoutes;
    private configureWebhook;
    private rotateSecret;
    private verifyWebhook;
    private listWebhooks;
    private getWebhook;
    private retryWebhook;
}
