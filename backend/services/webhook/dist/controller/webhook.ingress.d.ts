import { Router } from "express";
import { ShardRouter } from "@shared/database/shard-router";
import { WebhookService } from "../service/webhook.service";
export declare class WebhookIngressController {
    private readonly shardRouter;
    private webhookService;
    router: Router;
    constructor(shardRouter: ShardRouter, webhookService: WebhookService);
    private initializeRoutes;
    private handleWebhook;
}
