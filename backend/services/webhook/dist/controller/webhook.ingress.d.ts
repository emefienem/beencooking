import { Router } from "express";
import { ShardRouter } from "@shared/database/shard-router";
export declare class WebhookIngressController {
    private readonly shardRouter;
    router: Router;
    constructor(shardRouter: ShardRouter);
    private initializeRoutes;
    private handleWebhook;
}
