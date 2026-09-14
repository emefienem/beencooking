"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthController = void 0;
// backend/services/auth/src/controller/auth.ts
const express_1 = require("express");
const auth_service_1 = require("../service/auth.service");
const auth_schema_1 = require("../validation/auth.schema");
const validate_1 = require("@shared/validation/validate");
const logger_1 = require("@shared/logger/logger");
const helper_1 = require("@shared/utils/helper");
const middleware_1 = require("../http/middleware");
class AuthController {
    constructor(kafkaProducer, redisClient, shardRouter) {
        this.kafkaProducer = kafkaProducer;
        this.redisClient = redisClient;
        this.shardRouter = shardRouter;
        this.router = (0, express_1.Router)();
        this.authService = new auth_service_1.AuthService(kafkaProducer, redisClient, shardRouter);
        this.initializeRoutes();
    }
    initializeRoutes() {
        this.router.post("/demo", this.enterDemo.bind(this));
        this.router.post("/register", (0, validate_1.validate)(auth_schema_1.registerSchema), this.register.bind(this));
        this.router.post("/login", (0, validate_1.validate)(auth_schema_1.loginSchema), this.login.bind(this));
        this.router.post("/logout", this.logout.bind(this));
        this.router.post("/refresh", (0, validate_1.validate)(auth_schema_1.refreshTokenSchema), this.refresh.bind(this));
        this.router.post("/password-reset", this.requestPasswordReset.bind(this));
        this.router.post("/password-reset/confirm", this.confirmPasswordReset.bind(this));
        this.router.post("/2fa/setup", middleware_1.authenticate, this.setup2FA.bind(this));
        this.router.post("/2fa/enable", middleware_1.authenticate, this.enable2FA.bind(this));
        this.router.post("/2fa/disable", middleware_1.authenticate, this.disable2FA.bind(this));
    }
    async enterDemo(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0] ||
            req.socket.remoteAddress ||
            "";
        const userAgent = req.headers["user-agent"];
        try {
            const result = await this.authService.enterDemo(correlationId, ipAddress, userAgent);
            return res.status(200).json(result);
        }
        catch (error) {
            return res.status(500).json({
                message: "Unable to start demo",
            });
        }
    }
    async register(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        try {
            const result = await this.authService.register(req.body, correlationId);
            res.status(201).json({
                success: true,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("Registration failed", { error, correlationId });
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async login(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        try {
            const rateKey = `rate:login:${req.ip}`;
            const allowed = await this.redisClient.checkRateLimit(rateKey, 5, 900); // 5 attempts per 15 min
            if (!allowed) {
                res.status(429).json({
                    success: false,
                    error: "Too many login attempts",
                });
                return;
            }
            const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0] ||
                req.socket.remoteAddress ||
                "";
            const deviceFingerprint = (0, helper_1.getDeviceFingerprintFromHeaders)(req);
            const userAgent = req.headers["user-agent"];
            const result = await this.authService.login({
                ...req.body,
                deviceFingerprint,
            }, correlationId, ipAddress, userAgent);
            res.json({
                success: true,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("Login failed", { error, correlationId });
            res.status(401).json({
                success: false,
                error: error.message,
            });
        }
    }
    async logout(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        try {
            await this.authService.logout(req.body.refreshToken, correlationId);
            res.json({
                success: true,
                message: "Logged out successfully",
            });
        }
        catch (error) {
            logger_1.Logger.error("Logout failed", { error, correlationId });
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async refresh(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        try {
            const result = await this.authService.refreshToken(req.body.refreshToken, correlationId);
            res.json({
                success: true,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("Token refresh failed", { error, correlationId });
            res.status(401).json({
                success: false,
                error: error.message,
            });
        }
    }
    async requestPasswordReset(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        try {
            const result = await this.authService.requestPasswordReset(req.body.email, correlationId);
            res.json({
                success: true,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("Password reset request failed", { error, correlationId });
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async confirmPasswordReset(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        try {
            const { token, newPassword } = req.body;
            const result = await this.authService.resetPassword(token, newPassword, correlationId);
            res.json({
                success: true,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("Password reset confirmation failed", {
                error,
                correlationId,
            });
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async setup2FA(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        try {
            const result = await this.authService.setup2FA(req.body.userId, correlationId);
            res.json({
                success: true,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("2FA setup failed", { error, correlationId });
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async enable2FA(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        try {
            const { userId, token } = req.body;
            const result = await this.authService.enable2FA(userId, token, correlationId);
            res.json({
                success: true,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("2FA enable failed", { error, correlationId });
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async disable2FA(req, res) {
        const correlationId = req.headers["x-correlation-id"] || crypto.randomUUID();
        try {
            const { userId, token } = req.body;
            const result = await this.authService.disable2FA(userId, token, correlationId);
            res.json({
                success: true,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("2FA disable failed", { error, correlationId });
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
}
exports.AuthController = AuthController;
