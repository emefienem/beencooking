import { ShardRouter } from "@shared/database/shard-router";
import { WebhookService } from "../service/webhook.service";
export declare class WebhookJobScheduler {
    private webhookService;
    private shardRouter;
    constructor(shardRouter: ShardRouter, webhookService: WebhookService);
    start(): void;
    stop(): void;
}
