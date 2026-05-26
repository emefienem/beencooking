import { Router } from "express";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { AuditService } from "@shared/logger/audit";
export declare class MerchantController {
    private redisClient;
    private shardRouter;
    private auditService;
    router: Router;
    constructor(redisClient: RedisClient, shardRouter: ShardRouter, auditService: AuditService);
    private initializeRoutes;
    /** GET /v1/{env}/merchant/me */
    private getMyMerchant;
    private getActiveCountries;
    /**
     * GET /api/countries/:code
     * Get details for a specific country
     */
    private getCountryDetails;
    /** PATCH /v1/{env}/merchant/update */
    private updateMerchant;
    /** POST /v1/{env}/merchant/tier/refresh */
    private refreshMerchantTier;
    /** POST /v1/{env}/merchant/api-keys */
    private createApiKey;
    /**
     * GET /v1/{env}/merchant/api-keys
     * returns metadata only (NO raw keys)
     */
    private getApiKeys;
    /** POST /v1/{env}/merchant/api-keys/:id/revoke */
    private revokeApiKey;
    private getMyAuditLogs;
    private submitEarlyAccess;
}
