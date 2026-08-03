import { Router } from "express";
import { WebhookConfigService } from "../service/webhook.config.service";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { WebhookService } from "../service/webhook.service";
export declare class WebhookController {
    private readonly webhookConfigService;
    private shardRouter;
    private redisClient;
    private webhookService;
    router: Router;
    constructor(webhookConfigService: WebhookConfigService, shardRouter: ShardRouter, redisClient: RedisClient, webhookService: WebhookService);
    private initializeRoutes;
    private configureWebhook;
    private rotateSecret;
    private getConfig;
    private verifyWebhook;
    private listWebhooks;
    private getWebhook;
    private retryWebhook;
}
