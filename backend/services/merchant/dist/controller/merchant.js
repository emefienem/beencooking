"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MerchantController = void 0;
// backend/services/merchant/src/controller/merchant.ts
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const express_1 = require("express");
const logger_1 = require("@shared/logger/logger");
const middleware_1 = require("../http/middleware");
const prisma_1 = require("@shared/generated/prisma");
const environment_middleware_1 = require("@shared/middleware/environment.middleware");
const environment_resolver_1 = require("@shared/domain/environment/environment.resolver");
const merchant_mode_1 = require("@shared/domain/environment/merchant.mode");
const global_prisma_1 = require("@shared/database/global-prisma");
const country_config_1 = require("@shared/domain/country/country.config");
const apikey_service_1 = require("@shared/domain/api-keys/apikey.service");
const kyc_dto_1 = require("../dto/kyc.dto");
const storage_service_1 = require("../service/storage.service");
const upload_middleware_1 = require("../http/upload.middleware");
class MerchantController {
    constructor(redisClient, shardRouter, merchantService, kycService, auditService, documentService) {
        this.redisClient = redisClient;
        this.shardRouter = shardRouter;
        this.merchantService = merchantService;
        this.kycService = kycService;
        this.auditService = auditService;
        this.documentService = documentService;
        this.router = (0, express_1.Router)();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ==================== TEST ENVIRONMENT ROUTES ====================
        this.router.patch("/v1/test/update", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.updateMerchant.bind(this));
        this.router.get("/v1/test/me", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getMyMerchant.bind(this));
        this.router.post("/v1/test/api-keys", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.createApiKey.bind(this));
        this.router.get("/v1/test/api-keys", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getApiKeys.bind(this));
        this.router.post("/v1/test/api-keys/:id/revoke", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.revokeApiKey.bind(this));
        this.router.get("/v1/test/audit-logs", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getMyAuditLogs.bind(this));
        // ==================== LIVE ENVIRONMENT ROUTES ====================
        this.router.patch("/v1/live/update", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.updateMerchant.bind(this));
        this.router.get("/v1/live/me", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getMyMerchant.bind(this));
        this.router.post("/v1/live/api-keys", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.createApiKey.bind(this));
        this.router.get("/v1/live/api-keys", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getApiKeys.bind(this));
        this.router.post("/v1/live/api-keys/:id/revoke", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.revokeApiKey.bind(this));
        this.router.get("/v1/live/audit-logs", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getMyAuditLogs.bind(this));
        this.router.get("/countries", this.getActiveCountries.bind(this));
        this.router.get("/countries/code", this.getCountryDetails.bind(this));
        this.router.post("/v1/early-access", this.submitEarlyAccess.bind(this));
        this.router.post("/v1/kyc/submit", middleware_1.authenticate, this.submitKYC.bind(this));
        this.router.get("/v1/kyc/status", middleware_1.authenticate, this.getKYCStatus.bind(this));
        this.router.post("/v1/kyc/resubmit", middleware_1.authenticate, this.resubmitKYC.bind(this));
        this.router.post("/v1/documents/upload", middleware_1.authenticate, upload_middleware_1.documentUpload, this.uploadDocument.bind(this));
    }
    /** GET /v1/{env}/merchant/me */
    async getMyMerchant(req, res) {
        const pathEnv = req.pathEnvironment;
        try {
            const userId = req.user?.userId;
            const merchantId = req.merchant?.id;
            // fetch merchant from sharded DB
            const merchant = await this.shardRouter.executeScoped(userId, async (db) => {
                return db.merchant.findUnique({
                    where: { id: merchantId },
                    select: {
                        id: true,
                        userId: true,
                        businessName: true,
                        businessEmail: true,
                        testBalance: true,
                        liveBalance: true,
                        testCurrency: true,
                        liveCurrency: true,
                        isVerified: true,
                        isSuspended: true,
                        kycStatus: true,
                        createdAt: true,
                    },
                });
            });
            if (!merchant) {
                return res.status(404).json({ message: "Merchant not found" });
            }
            // fetch email from global user
            const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
                where: { id: userId },
                select: { email: true },
            });
            if (!globalUser) {
                return res.status(404).json({ message: "User not found" });
            }
            // determine environment and balance
            const balance = pathEnv === "live" ? merchant.liveBalance : merchant.testBalance;
            const currency = pathEnv === "live" ? merchant.liveCurrency : merchant.testCurrency;
            res.json({
                id: merchant.id,
                email: globalUser.email,
                businessName: merchant.businessName,
                businessEmail: merchant.businessEmail,
                isVerified: merchant.isVerified,
                balance,
                currency,
                environment: pathEnv,
                createdAt: merchant.createdAt,
                canUseLive: merchant.isVerified &&
                    merchant.kycStatus === "APPROVED" &&
                    environment_resolver_1.EnvironmentResolver.resolve(merchant) !== merchant_mode_1.MerchantMode.SUSPENDED,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to fetch merchant", { error, environment: pathEnv });
            res.status(400).json({ error: error.message });
        }
    }
    async getActiveCountries(req, res) {
        try {
            const countries = country_config_1.CountryService.getActiveCountries();
            res.json({
                countries: countries.map((c) => ({
                    code: c.code,
                    name: c.name,
                    currency: c.currency,
                    currencySymbol: country_config_1.CountryService.getCurrencySymbol(c.currency),
                    flag: c.flagEmoji,
                    region: c.region,
                })),
            });
        }
        catch (error) {
            res.status(500).json({ error: error.message });
        }
    }
    async getCountryDetails(req, res) {
        try {
            const { code } = req.params;
            const config = country_config_1.CountryService.getCountryConfig(code);
            if (!config.isActive) {
                return res.status(400).json({
                    error: `${config.name} is coming soon!`,
                    region: config.region,
                    comingSoon: true,
                });
            }
            res.json({
                code: config.code,
                name: config.name,
                currency: config.currency,
                currencySymbol: country_config_1.CountryService.getCurrencySymbol(config.currency),
                flag: config.flagEmoji,
                phonePrefix: config.phonePrefix,
                paymentMethods: config.paymentMethods,
                kycRequired: config.kycRequired,
                taxRate: config.taxRate,
            });
        }
        catch (error) {
            res.status(404).json({ error: "Country not found" });
        }
    }
    /** PATCH /v1/{env}/merchant/update */
    async updateMerchant(req, res) {
        const pathEnv = req.pathEnvironment;
        try {
            const merchantId = req.merchant?.id;
            const userId = req.user?.userId;
            if (!merchantId)
                return res.status(403).json({ error: "Merchant access required" });
            const updated = await this.merchantService.updateMerchant(userId, merchantId, req.body);
            res.json({ ...updated, environment: pathEnv });
        }
        catch (error) {
            logger_1.Logger.error("Update merchant failed", { error });
            res.status(400).json({ error: error.message });
        }
    }
    /** POST /v1/kyc/submit */
    async submitKYC(req, res) {
        try {
            const userId = req.user?.userId;
            if (!userId) {
                return res.status(403).json({ error: "Authentication required" });
            }
            const merchantId = req.merchant?.id;
            if (!merchantId)
                return res.status(404).json({ error: "Merchant not found" });
            let normalized;
            try {
                normalized = (0, kyc_dto_1.validateAndNormalizeKYCSubmission)(req.body);
            }
            catch (err) {
                if (err instanceof kyc_dto_1.KYCValidationError) {
                    return res
                        .status(400)
                        .json({ error: "Validation failed", details: err.errors });
                }
                throw err;
            }
            const result = await this.kycService.submit(userId, merchantId, normalized);
            return res.status(201).json(result);
        }
        catch (error) {
            logger_1.Logger.error("KYC submission failed", { error: error.message });
            return res.status(400).json({ error: error.message });
        }
    }
    /** GET /v1/kyc/status */
    async getKYCStatus(req, res) {
        try {
            const userId = req.user?.userId;
            if (!userId) {
                return res.status(403).json({ error: "Authentication required" });
            }
            const merchantId = req.merchant?.id;
            if (!merchantId) {
                return res.status(404).json({ error: "Merchant not found" });
            }
            const status = await this.kycService.getKYCStatus(userId, merchantId);
            return res.json(status);
        }
        catch (error) {
            logger_1.Logger.error("Failed to fetch KYC status", { error: error.message });
            return res.status(400).json({ error: error.message });
        }
    }
    /** POST /v1/documents/upload — multipart, field name "file", body field "purpose" */
    async uploadDocument(req, res) {
        try {
            const userId = req.user?.userId;
            if (!userId)
                return res.status(403).json({ error: "Authentication required" });
            const merchantId = req.merchant?.id;
            if (!merchantId)
                return res.status(404).json({ error: "Merchant not found" });
            const file = req.file;
            const purpose = req.body?.purpose;
            const validPurposes = [
                "identity",
                "proof_of_address",
                "business_registration",
            ];
            if (!file)
                return res.status(400).json({ error: "No file provided" });
            if (!validPurposes.includes(purpose)) {
                return res.status(400).json({ error: "Invalid document purpose" });
            }
            const uploaded = await storage_service_1.StorageService.upload(file.buffer, file.originalname, file.mimetype, purpose);
            await this.documentService.recordUpload(userId, merchantId, uploaded.url, purpose);
            return res.status(201).json({ url: uploaded.url });
        }
        catch (error) {
            logger_1.Logger.error("Document upload failed", { error: error.message });
            return res.status(400).json({ error: error.message });
        }
    }
    /** POST /v1/kyc/resubmit */
    async resubmitKYC(req, res) {
        try {
            const userId = req.user?.userId;
            if (!userId) {
                return res.status(403).json({ error: "Authentication required" });
            }
            const merchantId = req.merchant?.id;
            if (!merchantId) {
                return res.status(404).json({ error: "Merchant not found" });
            }
            let normalized;
            try {
                normalized = (0, kyc_dto_1.validateAndNormalizeKYCSubmission)(req.body);
            }
            catch (err) {
                if (err instanceof kyc_dto_1.KYCValidationError) {
                    return res
                        .status(400)
                        .json({ error: "Validation failed", details: err.errors });
                }
                throw err;
            }
            const result = await this.kycService.resubmitKYC(userId, merchantId, normalized);
            return res.status(201).json(result);
        }
        catch (error) {
            logger_1.Logger.error("KYC resubmission failed", { error: error.message });
            return res.status(400).json({ error: error.message });
        }
    }
    /** POST /v1/{env}/merchant/api-keys */
    async createApiKey(req, res) {
        const pathEnv = req.pathEnvironment;
        try {
            const merchantId = req.merchant?.id;
            const userId = req.user?.userId;
            if (!merchantId || !userId)
                return res.status(403).json({ error: "Merchant access required" });
            const { name, environment } = req.body;
            if (!name || !environment) {
                return res.status(400).json({
                    error: "name and environment are required",
                });
            }
            if (environment !== prisma_1.ApiKeyEnvironment.TEST &&
                environment !== prisma_1.ApiKeyEnvironment.LIVE) {
                return res.status(400).json({
                    error: "Invalid environment",
                });
            }
            const result = await apikey_service_1.ApiKeyService.createUserKey(merchantId, userId, name, environment);
            // a message if a live key was automatically revoked
            let message = result.message;
            if (environment === prisma_1.ApiKeyEnvironment.LIVE) {
                const liveKeys = await apikey_service_1.ApiKeyService.listKeys(merchantId, userId);
                const activeLiveKeys = liveKeys.filter((k) => k.environment === prisma_1.ApiKeyEnvironment.LIVE && !k.isRevoked);
                if (activeLiveKeys.length > 5) {
                    message +=
                        " Note: The oldest live key was automatically revoked to enforce the 5-key limit.";
                }
            }
            return res.status(201).json({ ...result, message, environment: pathEnv });
        }
        catch (error) {
            logger_1.Logger.error("Failed to create API key", {
                error: error.message,
                environment: pathEnv,
            });
            return res.status(400).json({ error: error.message });
        }
    }
    /**
     * GET /v1/{env}/merchant/api-keys
     * returns metadata only (NO raw keys)
     */
    async getApiKeys(req, res) {
        const pathEnv = req.pathEnvironment;
        try {
            const merchantId = req.merchant?.id;
            const userId = req.user?.userId;
            if (!merchantId || !userId) {
                return res.status(403).json({ error: "Merchant access required" });
            }
            const keys = await apikey_service_1.ApiKeyService.listKeys(userId, merchantId);
            return res.json({ keys, environment: pathEnv });
        }
        catch (error) {
            logger_1.Logger.error("Failed to fetch API keys", {
                error: error.message,
                environment: pathEnv,
            });
            return res.status(400).json({ error: error.message });
        }
    }
    /** POST /v1/{env}/merchant/api-keys/:id/revoke */
    async revokeApiKey(req, res) {
        const pathEnv = req.pathEnvironment;
        try {
            const userId = req.user?.userId;
            const { id } = req.params;
            if (!userId) {
                return res.status(403).json({ error: "Merchant access required" });
            }
            await apikey_service_1.ApiKeyService.revokeKey(userId, id);
            return res.json({ success: true, environment: pathEnv });
        }
        catch (error) {
            logger_1.Logger.error("Failed to revoke API key", {
                error: error.message,
                environment: pathEnv,
            });
            return res.status(400).json({ error: error.message });
        }
    }
    async getMyAuditLogs(req, res) {
        try {
            const merchantId = req.merchant?.id;
            if (!merchantId)
                return res.status(403).json({ error: "Merchant context required" });
            const environment = req.pathEnvironment === "live" ? prisma_1.Environment.LIVE : prisma_1.Environment.TEST;
            const limit = Number(req.query.limit ?? 50);
            const logs = await this.auditService.getMerchantLogs(merchantId, environment, limit);
            res.json({
                success: true,
                data: logs,
            });
        }
        catch (err) {
            res.status(500).json({
                success: false,
                error: err.message,
            });
        }
    }
    async submitEarlyAccess(req, res) {
        try {
            const { email, companyName, role, industry, country, currentPaymentProvider, biggestPaymentChallenge, monthlyPaymentVolume, message, } = req.body;
            // Validation
            if (!email || !role || !country || !biggestPaymentChallenge) {
                return res.status(400).json({
                    error: "Please fill in all required fields.",
                });
            }
            if ((role === "Merchant" || role === "Founder") &&
                (!companyName || !industry)) {
                return res.status(400).json({
                    error: "Company name and industry are required.",
                });
            }
            // Email validation
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                return res.status(400).json({
                    error: "Invalid email address",
                });
            }
            // Check for duplicate (prevent spam)
            const existing = await global_prisma_1.GlobalPrisma.earlyAccessRequest.findFirst({
                where: {
                    email: email.toLowerCase(),
                    createdAt: {
                        gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
                    },
                },
            });
            if (existing) {
                return res.status(429).json({
                    error: "You've already submitted a request recently",
                });
            }
            // Create early access request
            const request = await global_prisma_1.GlobalPrisma.earlyAccessRequest.create({
                data: {
                    email: email.toLowerCase(),
                    companyName,
                    role,
                    industry,
                    country,
                    currentPaymentProvider,
                    biggestPaymentChallenge,
                    monthlyPaymentVolume,
                    message: message || null,
                },
            });
            logger_1.Logger.info("Early access request created", {
                id: request.id,
                email: request.email,
                companyName: request.companyName,
                role: request.role,
                industry: request.industry,
                country: request.country,
            });
            res.status(201).json({
                success: true,
                message: "Thank you for your interest! We'll be in touch soon.",
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to create early access request", { error });
            res.status(500).json({
                error: "Failed to submit request. Please try again.",
            });
        }
    }
    async getBranding(req, res) {
        const merchantId = req.merchant?.id;
        const userId = req.user?.userId;
        if (!userId || !merchantId)
            throw new Error("User not found");
        try {
            return res.json(await this.merchantService.getBranding(userId, merchantId));
        }
        catch (err) {
            logger_1.Logger.error("getBranding failed", { merchantId, error: err.message });
            return res.status(400).json({ message: err.message });
        }
    }
    async updateBranding(req, res) {
        const merchantId = req.merchant?.id;
        const userId = req.user?.userId;
        if (!userId || !merchantId)
            throw new Error("User not found");
        try {
            const updated = await this.merchantService.updateBranding(userId, merchantId, req.body);
            return res.json(updated);
        }
        catch (err) {
            logger_1.Logger.error("updateBranding failed", { merchantId, error: err.message });
            return res.status(400).json({ message: err.message });
        }
    }
}
exports.MerchantController = MerchantController;
