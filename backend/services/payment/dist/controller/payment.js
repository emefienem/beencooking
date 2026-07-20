"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentController = void 0;
// backend/services/payment/src/controller/payment.ts
const express_1 = require("express");
const payment_service_1 = require("../service/payment.service");
const logger_1 = require("@shared/logger/logger");
const helper_1 = require("@shared/utils/helper");
const middleware_1 = require("../http/middleware");
const environment_middleware_1 = require("@shared/middleware/environment.middleware");
const idempotency_middleware_1 = require("../middleware/idempotency.middleware");
const refund_service_1 = require("../service/refund.service");
const dispute_service_1 = require("../service/dispute.service");
class PaymentController {
    constructor(kafkaProducer, redisClient, shardRouter) {
        this.kafkaProducer = kafkaProducer;
        this.redisClient = redisClient;
        this.shardRouter = shardRouter;
        this.router = (0, express_1.Router)();
        this.paymentService = new payment_service_1.PaymentService(shardRouter, redisClient, kafkaProducer);
        this.refundService = new refund_service_1.RefundService(shardRouter, redisClient, kafkaProducer);
        this.disputeService = new dispute_service_1.DisputeService(shardRouter, redisClient, kafkaProducer);
        this.idempotency = new idempotency_middleware_1.IdempotencyMiddleware(shardRouter, redisClient);
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ==================== TEST ENVIRONMENT ROUTES ====================
        this.router.post("/v1/test/create-intent", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.createPaymentIntent.bind(this));
        this.router.get("/v1/test/intents/:id", environment_middleware_1.environmentRouteMiddleware, this.getPayment.bind(this));
        this.router.post("/v1/test/confirm-intent/:id", environment_middleware_1.environmentRouteMiddleware, this.confirmPayment.bind(this));
        this.router.post("/v1/test/cancel-intent/:id", environment_middleware_1.environmentRouteMiddleware, this.cancelPaymentIntent.bind(this));
        this.router.post("/v1/test/process-payment/:id", environment_middleware_1.environmentRouteMiddleware, this.processPayment.bind(this));
        this.router.post("/v1/test/recover-intent/:id", environment_middleware_1.environmentRouteMiddleware, this.recoverPayment.bind(this));
        this.router.post("/v1/test/refund", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.refundPayment.bind(this));
        this.router.get("/v1/test/get-refunds", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getRefunds.bind(this));
        this.router.get("/v1/test/get-refund/:id", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getRefundById.bind(this));
        this.router.post("/v1/test/disputes/create", environment_middleware_1.environmentRouteMiddleware, this.createDispute.bind(this));
        this.router.post("/v1/test/disputes/:id/resolve", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.resolveDispute.bind(this));
        this.router.get("/v1/test/disputes", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getDisputes.bind(this));
        // ==================== LIVE ENVIRONMENT ROUTES ====================
        this.router.post("/v1/live/create-intent", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.createPaymentIntent.bind(this));
        this.router.get("/v1/live/intents/:id", environment_middleware_1.environmentRouteMiddleware, this.getPayment.bind(this));
        this.router.post("/v1/live/confirm-intent/:id", environment_middleware_1.environmentRouteMiddleware, this.confirmPayment.bind(this));
        this.router.post("/v1/live/cancel-intent/:id", environment_middleware_1.environmentRouteMiddleware, this.cancelPaymentIntent.bind(this));
        this.router.post("/v1/live/process-payment/:id", environment_middleware_1.environmentRouteMiddleware, this.processPayment.bind(this));
        this.router.post("/v1/live/recover-intent/:id", environment_middleware_1.environmentRouteMiddleware, this.recoverPayment.bind(this));
        this.router.post("/v1/live/refund", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.refundPayment.bind(this));
        this.router.get("/v1/live/get-refunds", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getRefunds.bind(this));
        this.router.get("/v1/live/get-refund/:id", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getRefundById.bind(this));
        this.router.post("/v1/live/disputes/create", environment_middleware_1.environmentRouteMiddleware, this.createDispute.bind(this));
        this.router.post("/v1/live/disputes/:id/resolve", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.resolveDispute.bind(this));
        this.router.get("/v1/live/disputes", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getDisputes.bind(this));
    }
    async createPaymentIntent(req, res) {
        if (!req.merchant || !req.user) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const merchantId = req.merchant.id;
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv === "live" ? "LIVE" : "TEST";
        const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0] ||
            req.socket.remoteAddress ||
            "";
        const rateKey = `rate:create-intent:${merchantId}`;
        const allowed = await this.redisClient.checkRateLimit(rateKey, 50, 60);
        if (!allowed) {
            logger_1.SecurityLogger.rateLimitExceeded(ipAddress, "/create-intent");
            return res.status(429).json({
                error: "Too many payment intent requests",
            });
        }
        const idempotencyKey = req.headers["idempotency-key"];
        if (!idempotencyKey) {
            return res.status(400).json({
                error: "Idempotency-Key header is required",
            });
        }
        const deviceFingerprint = (0, helper_1.getDeviceFingerprintFromHeaders)(req);
        const userAgent = req.headers["user-agent"];
        try {
            const { amount, description, bankAccountNumber, senderName, merchantCustomerRef, metadata, } = req.body;
            if (!amount || amount <= 0) {
                return res.status(400).json({ error: "Valid amount is required" });
            }
            const result = await this.idempotency.process(idempotencyKey, `${merchantId}:${environment}:create-intent`, "/create-intent", req.body, () => this.paymentService.createPaymentIntent({
                merchantId,
                amount,
                description,
                ipAddress,
                deviceFingerprint,
                userAgent,
                bankAccountNumber,
                senderName,
                merchantCustomerRef,
                metadata,
            }, environment));
            logger_1.PaymentLogger.intentCreated(merchantId, result.id, Number(result.amount));
            res.status(201).json({
                success: true,
                environment: pathEnv,
                data: {
                    paymentIntentId: result.id,
                    amount: result.amount,
                    currency: result.currency,
                    status: result.status,
                    expiresAt: result.expiresAt,
                },
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to create payment intent", {
                error: error.message,
                merchantId,
                environment: pathEnv,
            });
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    /**
     * Confirm payment intent
     * NO AUTH REQUIRED (customer confirms payment anonymously)
     */
    async confirmPayment(req, res) {
        const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0] ||
            req.socket.remoteAddress ||
            "";
        const pathEnv = req.pathEnvironment;
        const rateKey = `rate:confirm:${ipAddress}`;
        const allowed = await this.redisClient.checkRateLimit(rateKey, 20, 60);
        if (!allowed) {
            logger_1.SecurityLogger.rateLimitExceeded(ipAddress, "/confirm-intent");
            return res.status(429).json({
                error: "Too many confirmation attempts",
            });
        }
        try {
            const result = await this.paymentService.confirmPaymentIntent(req.params.id, pathEnv);
            res.json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error(error);
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    /**
     * Cancel payment intent
     * NO AUTH REQUIRED (customer cancels checkout)
     */
    async cancelPaymentIntent(req, res) {
        const pathEnv = req.pathEnvironment;
        const paymentIntentId = req.params.id;
        if (!paymentIntentId) {
            return res.status(400).json({
                success: false,
                error: "paymentIntentId is required",
            });
        }
        try {
            const result = await this.paymentService.cancelPaymentIntent(paymentIntentId, pathEnv);
            res.json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to cancel payment intent", {
                error: error.message,
                paymentIntentId,
                environment: pathEnv,
            });
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    /**
     * Process payment
     * NO AUTH REQUIRED (customer completes payment anonymously)
     */
    async processPayment(req, res) {
        const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0] ||
            req.socket.remoteAddress ||
            "";
        const pathEnv = req.pathEnvironment;
        const rateKey = `rate:process:${ipAddress}`;
        const allowed = await this.redisClient.checkRateLimit(rateKey, 5, 60);
        if (!allowed) {
            logger_1.SecurityLogger.rateLimitExceeded(ipAddress, "/process-payment");
            return res.status(429).json({
                error: "Too many payment attempts",
            });
        }
        const idempotencyKey = req.headers["idempotency-key"];
        if (!idempotencyKey) {
            return res.status(400).json({
                error: "Idempotency-Key header is required",
            });
        }
        try {
            const { paymentMethod, cardLast4, cardBrand, senderBankName, senderAccountLast4, simulation, } = req.body;
            const paymentIntentId = req.params.id;
            if (!paymentIntentId)
                return res.status(400).json({ error: "PaymentIntentId required" });
            if (!paymentMethod)
                return res.status(400).json({ error: "paymentMethod is required" });
            logger_1.PaymentLogger.paymentProcessing(paymentIntentId, paymentMethod);
            const result = await this.idempotency.process(idempotencyKey, `${paymentIntentId}:${pathEnv}:process-payment`, "/process-payment", req.body, () => this.paymentService.processPayment({
                paymentIntentId,
                paymentMethod,
                cardLast4,
                cardBrand,
                senderBankName,
                senderAccountLast4,
                ipAddress,
                userAgent: req.headers["user-agent"] || "",
                simulation,
                deviceFingerprint: (0, helper_1.getDeviceFingerprintFromHeaders)(req),
            }, pathEnv));
            logger_1.PaymentLogger.paymentCompleted(paymentIntentId, result.transactionId, result.amount);
            res.json({
                success: true,
                environment: pathEnv,
                data: {
                    transactionId: result.transactionId,
                    status: result.status,
                    amount: result.amount,
                    fee: result.fee,
                    netAmount: result.netAmount,
                },
            });
        }
        catch (error) {
            logger_1.PaymentLogger.paymentFailed(req.body.paymentIntentId, error.message);
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async recoverPayment(req, res) {
        const pathEnv = req.pathEnvironment;
        try {
            const paymentIntentId = req.params.id;
            if (!paymentIntentId) {
                return res.status(400).json({
                    success: false,
                    error: "Payment Intent ID is required",
                });
            }
            const result = await this.paymentService.recoverPaymentIntent(paymentIntentId, pathEnv);
            res.json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to recover payment intent", {
                error: error.message,
                environment: pathEnv,
            });
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async getPayment(req, res) {
        // if (!req.merchant) {
        //   return res.status(403).json({ error: "Merchant access required" });
        // }
        const pathEnv = req.pathEnvironment;
        try {
            const result = await this.paymentService.getPublicPaymentIntent(req.params.id, pathEnv);
            if (!result) {
                return res.status(404).json({ error: "Payment intent not found" });
            }
            res.json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    /**
     * Refund payment
     * REQUIRES MERCHANT AUTH
     */
    async refundPayment(req, res) {
        if (!req.merchant) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const pathEnv = req.pathEnvironment;
        try {
            const { transactionId, amount, reason, notes } = req.body;
            if (!transactionId) {
                return res.status(400).json({ error: "transactionId is required" });
            }
            const result = await this.refundService.createRefund({
                transactionId,
                amount,
                reason,
                notes,
            }, pathEnv);
            res.status(201).json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async getRefunds(req, res) {
        if (!req.merchant) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const pathEnv = req.pathEnvironment;
        try {
            const merchantId = req.merchant.id;
            const userId = req.user?.userId;
            const filters = {
                status: req.query.status,
                transactionId: req.query.transactionId,
                startDate: req.query.startDate,
                endDate: req.query.endDate,
                limit: req.query.limit
                    ? parseInt(req.query.limit)
                    : undefined,
                offset: req.query.offset
                    ? parseInt(req.query.offset)
                    : undefined,
            };
            const result = await this.refundService.getRefunds(merchantId, userId, pathEnv, filters);
            res.json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to fetch refunds", {
                error: error.message,
                environment: pathEnv,
            });
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async getRefundById(req, res) {
        if (!req.merchant) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const pathEnv = req.pathEnvironment;
        try {
            const merchantId = req.merchant.id;
            const userId = req.user?.userId;
            const { id } = req.params;
            const refund = await this.refundService.getRefundById(id, merchantId, userId, pathEnv);
            res.json({
                success: true,
                environment: pathEnv,
                data: refund,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to fetch refund", {
                error: error.message,
                environment: pathEnv,
            });
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async createDispute(req, res) {
        const pathEnv = req.pathEnvironment;
        try {
            const { transactionId, amount, reason } = req.body;
            if (!transactionId || !reason) {
                return res
                    .status(400)
                    .json({ error: "transactionId and reason are required" });
            }
            const result = await this.disputeService.createDispute({
                transactionId,
                amount,
                reason,
            }, pathEnv);
            res.status(201).json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async resolveDispute(req, res) {
        if (!req.merchant) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const pathEnv = req.pathEnvironment;
        try {
            const disputeId = req.params.id;
            const { outcome } = req.body;
            if (!disputeId || !outcome || !["WON", "LOST"].includes(outcome)) {
                return res
                    .status(400)
                    .json({ error: "Valid disputeId and outcome are required" });
            }
            const result = await this.disputeService.resolveDispute(disputeId, outcome, pathEnv);
            res.json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async getDisputes(req, res) {
        if (!req.merchant) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const pathEnv = req.pathEnvironment;
        const merchantId = req.merchant.id;
        const status = req.query.status;
        try {
            const disputes = await this.disputeService.getDisputes(merchantId, pathEnv, status);
            res.json({
                success: true,
                environment: pathEnv,
                data: disputes,
            });
        }
        catch (error) {
            res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
}
exports.PaymentController = PaymentController;
