import { Router } from "express";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { MerchantService } from "../service/merchant.service";
import { AuditService } from "@shared/logger/audit";
import KYCService from "../service/kycService";
import { DocumentService } from "../service/document.service";
export declare class MerchantController {
    private redisClient;
    private shardRouter;
    private merchantService;
    private kycService;
    private auditService;
    private documentService;
    router: Router;
    constructor(redisClient: RedisClient, shardRouter: ShardRouter, merchantService: MerchantService, kycService: KYCService, auditService: AuditService, documentService: DocumentService);
    private initializeRoutes;
    /** GET /v1/{env}/merchant/me */
    private getMyMerchant;
    private getActiveCountries;
    private getCountryDetails;
    /** PATCH /v1/{env}/merchant/update */
    private updateMerchant;
    /** POST /v1/kyc/submit */
    private submitKYC;
    /** GET /v1/kyc/status */
    private getKYCStatus;
    /** POST /v1/documents/upload — multipart, field name "file", body field "purpose" */
    private uploadDocument;
    /** POST /v1/kyc/resubmit */
    private resubmitKYC;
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
    private getBranding;
    private updateBranding;
}
