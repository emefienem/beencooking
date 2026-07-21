"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MerchantController = void 0;
// backend/services/merchant/src/controller/merchant.ts
const express_1 = require("express");
const logger_1 = require("@shared/logger/logger");
const middleware_1 = require("../http/middleware");
const merchant_service_1 = require("../service/merchant.service");
const prisma_1 = require("@shared/generated/prisma");
const environment_middleware_1 = require("@shared/middleware/environment.middleware");
const environment_resolver_1 = require("@shared/domain/environment/environment.resolver");
const merchant_mode_1 = require("@shared/domain/environment/merchant.mode");
const global_prisma_1 = require("@shared/database/global-prisma");
const country_config_1 = require("@shared/domain/country/country.config");
const audit_1 = require("@shared/logger/audit");
const apikey_service_1 = require("@shared/domain/api-keys/apikey.service");
class MerchantController {
    constructor(redisClient, shardRouter, auditService) {
        this.redisClient = redisClient;
        this.shardRouter = shardRouter;
        this.auditService = auditService;
        this.router = (0, express_1.Router)();
        this.initializeRoutes();
        this.auditService = new audit_1.AuditService(shardRouter);
    }
    initializeRoutes() {
        // ==================== TEST ENVIRONMENT ROUTES ====================
        this.router.patch("/v1/test/update", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.updateMerchant.bind(this));
        this.router.post("/v1/test/tier/refresh", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.refreshMerchantTier.bind(this));
        this.router.get("/v1/test/me", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getMyMerchant.bind(this));
        this.router.post("/v1/test/api-keys", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.createApiKey.bind(this));
        this.router.get("/v1/test/api-keys", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getApiKeys.bind(this));
        this.router.post("/v1/test/api-keys/:id/revoke", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.revokeApiKey.bind(this));
        this.router.get("/v1/test/audit-logs", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getMyAuditLogs.bind(this));
        // ==================== LIVE ENVIRONMENT ROUTES ====================
        this.router.patch("/v1/live/update", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.updateMerchant.bind(this));
        this.router.post("/v1/live/tier/refresh", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.refreshMerchantTier.bind(this));
        this.router.get("/v1/live/me", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getMyMerchant.bind(this));
        this.router.post("/v1/live/api-keys", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.createApiKey.bind(this));
        this.router.get("/v1/live/api-keys", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getApiKeys.bind(this));
        this.router.post("/v1/live/api-keys/:id/revoke", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.revokeApiKey.bind(this));
        this.router.get("/v1/live/audit-logs", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getMyAuditLogs.bind(this));
        this.router.get("/countries", this.getActiveCountries.bind(this));
        this.router.get("/countries/code", this.getCountryDetails.bind(this));
        this.router.post("/v1/early-access", this.submitEarlyAccess.bind(this));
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
    /**
     * GET /api/countries/:code
     * Get details for a specific country
     */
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
            const updated = await merchant_service_1.MerchantService.updateMerchant(userId, merchantId, req.body);
            res.json({ ...updated, environment: pathEnv });
        }
        catch (error) {
            logger_1.Logger.error("Update merchant failed", { error });
            res.status(400).json({ error: error.message });
        }
    }
    /** POST /v1/{env}/merchant/tier/refresh */
    async refreshMerchantTier(req, res) {
        const pathEnv = req.pathEnvironment;
        try {
            const merchantId = req.merchant?.id;
            const userId = req.user?.userId;
            if (!merchantId) {
                return res.status(403).json({ error: "Merchant access required" });
            }
            await merchant_service_1.MerchantService.updateMerchantTier(userId, merchantId);
            res.json({ status: "ok", environment: pathEnv });
        }
        catch (error) {
            logger_1.Logger.error("Refresh merchant tier failed", {
                error,
                environment: pathEnv,
            });
            res.status(400).json({ error: error.message });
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
}
exports.MerchantController = MerchantController;
