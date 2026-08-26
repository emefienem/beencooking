import { Router } from "express";
import { SupportService } from "../service/support.service";
import { RedisClient } from "@shared/database/redis";
export declare class SupportController {
    private supportService;
    private redisClient;
    router: Router;
    constructor(supportService: SupportService, redisClient: RedisClient);
    private initializeRoutes;
    private createAuthenticatedTicket;
    private createPublicTicket;
}
