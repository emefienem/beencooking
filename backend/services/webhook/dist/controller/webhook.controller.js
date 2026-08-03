"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookController = void 0;
// backend/services/webhook/src/controller/merchant.webhook.controller.ts
const express_1 = require("express");
const middleware_1 = require("../http/middleware");
const environment_middleware_1 = require("@shared/middleware/environment.middleware");
class WebhookController {
    constructor(webhookConfigService, shardRouter, redisClient, webhookService) {
        this.webhookConfigService = webhookConfigService;
        this.shardRouter = shardRouter;
        this.redisClient = redisClient;
        this.webhookService = webhookService;
        this.router = (0, express_1.Router)();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ==================== TEST ENVIRONMENT ROUTES ====================
        this.router.post("/v1/test/configure", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.configureWebhook.bind(this));
        this.router.post("/v1/test/verify", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.verifyWebhook.bind(this));
        this.router.get("/v1/test/config", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getConfig.bind(this));
        this.router.post("/v1/test/rotate-secret", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.rotateSecret.bind(this));
        this.router.get("/v1/test/deliveries", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.listWebhooks.bind(this));
        this.router.get("/v1/test/deliveries/:id", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getWebhook.bind(this));
        this.router.post("/v1/test/deliveries/:id/retry", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.retryWebhook.bind(this));
        // ==================== LIVE ENVIRONMENT ROUTES ====================
        this.router.post("/v1/live/configure", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.configureWebhook.bind(this));
        this.router.post("/v1/live/verify", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.verifyWebhook.bind(this));
        this.router.get("/v1/live/config", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getConfig.bind(this));
        this.router.post("/v1/live/rotate-secret", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.rotateSecret.bind(this));
        this.router.get("/v1/live/deliveries", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.listWebhooks.bind(this));
        this.router.get("/v1/live/deliveries/:id", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.getWebhook.bind(this));
        this.router.post("/v1/live/deliveries/:id/retry", middleware_1.authenticate, environment_middleware_1.environmentRouteMiddleware, this.retryWebhook.bind(this));
    }
    async configureWebhook(req, res) {
        if (!req.merchant || !req.user) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const { url, events } = req.body;
        const pathEnv = req.pathEnvironment;
        if (!url || !Array.isArray(events)) {
            return res.status(400).json({ error: "url and events are required" });
        }
        const environment = pathEnv.toUpperCase() === "LIVE" ? "LIVE" : "TEST";
        const result = await this.webhookConfigService.configureWebhook(req.merchant.id, req.user.userId, url, events, environment);
        res.status(201).json({
            success: true,
            environment: pathEnv,
            data: result,
        });
    }
    async rotateSecret(req, res) {
        if (!req.merchant || !req.user) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv.toUpperCase() === "LIVE" ? "LIVE" : "TEST";
        const result = await this.webhookConfigService.rotateSecret(req.merchant.id, req.user.userId, environment);
        res.json({
            success: true,
            environment: pathEnv,
            data: result,
        });
    }
    async getConfig(req, res) {
        if (!req.merchant || !req.user) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv.toUpperCase() === "LIVE" ? "LIVE" : "TEST";
        try {
            const result = await this.webhookConfigService.getConfig(req.merchant.id, req.user.userId, environment);
            res.json({ success: true, environment: pathEnv, data: result });
        }
        catch (error) {
            res.status(404).json({ error: error.message });
        }
    }
    async verifyWebhook(req, res) {
        if (!req.merchant || !req.user) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const { token } = req.body;
        const pathEnv = req.pathEnvironment;
        if (!token)
            return res.status(400).json({ error: "Token required" });
        const environment = pathEnv.toUpperCase() === "LIVE" ? "LIVE" : "TEST";
        try {
            const result = await this.webhookConfigService.verifyWebhook(req.merchant.id, req.user.userId, token, environment);
            res.json({ success: true, environment: pathEnv, data: result });
        }
        catch (error) {
            res.status(400).json({ error: error.message });
        }
    }
    async listWebhooks(req, res) {
        if (!req.merchant || !req.user) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const limit = Number(req.query.limit || 50);
        const pathEnv = req.pathEnvironment;
        const webhooks = await this.webhookService.getMerchantWebhooks(req.merchant.id, req.user.userId, limit);
        res.json({
            success: true,
            environment: pathEnv,
            data: webhooks,
        });
    }
    async getWebhook(req, res) {
        if (!req.user) {
            return res.status(403).json({ error: "Unauthorized" });
        }
        const pathEnv = req.pathEnvironment;
        const webhook = await this.webhookService.getWebhookStatus(req.params.id, req.user.userId);
        if (!webhook) {
            return res.status(404).json({ error: "Webhook not found" });
        }
        res.json({
            success: true,
            environment: pathEnv,
            data: webhook,
        });
    }
    async retryWebhook(req, res) {
        if (!req.user) {
            return res.status(403).json({ error: "Unauthorized" });
        }
        const pathEnv = req.pathEnvironment;
        await this.webhookService.retryWebhook(req.params.id, req.user.userId);
        res.json({
            success: true,
            environment: pathEnv,
            message: "Webhook retry initiated",
        });
    }
}
exports.WebhookController = WebhookController;
