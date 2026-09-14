"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentController = void 0;
// backend/services/payment/src/controller/payment.ts
const express_1 = require("express");
const logger_1 = require("@shared/logger/logger");
const helper_1 = require("@shared/utils/helper");
const middleware_1 = require("../http/middleware");
const environment_middleware_1 = require("@shared/middleware/environment.middleware");
const prisma_1 = require("@shared/generated/prisma");
const idempotency_middleware_1 = require("../middleware/idempotency.middleware");
const payout_service_1 = require("../service/payout.service");
class PaymentController {
    constructor(kafkaProducer, redisClient, shardRouter, paymentService, refundService, disputeService, subscriptionPlanService, customerSubscriptionService, stripeService, payoutService, stripeConnectService) {
        this.kafkaProducer = kafkaProducer;
        this.redisClient = redisClient;
        this.shardRouter = shardRouter;
        this.paymentService = paymentService;
        this.refundService = refundService;
        this.disputeService = disputeService;
        this.subscriptionPlanService = subscriptionPlanService;
        this.customerSubscriptionService = customerSubscriptionService;
        this.stripeService = stripeService;
        this.payoutService = payoutService;
        this.stripeConnectService = stripeConnectService;
        this.router = (0, express_1.Router)();
        this.idempotency = new idempotency_middleware_1.IdempotencyMiddleware(shardRouter, redisClient);
        this.initializeRoutes();
    }
    initializeRoutes() {
        for (const env of ["test", "live"]) {
            const route = `/v1/${env}`;
            // Payments
            this.router.post(`${route}/create-intent`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.createPaymentIntent.bind(this));
            this.router.get(`${route}/intents/:id`, environment_middleware_1.environmentRouteMiddleware, this.getPayment.bind(this));
            this.router.post(`${route}/confirm-intent/:id`, environment_middleware_1.environmentRouteMiddleware, this.confirmPayment.bind(this));
            this.router.post(`${route}/cancel-intent/:id`, environment_middleware_1.environmentRouteMiddleware, this.cancelPaymentIntent.bind(this));
            this.router.post(`${route}/process-payment/:id`, environment_middleware_1.environmentRouteMiddleware, this.processPayment.bind(this));
            // Subscription plans
            this.router.post(`${route}/plans`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.createSubscriptionPlan.bind(this));
            this.router.get(`${route}/plans`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getSubscriptionPlans.bind(this));
            this.router.get(`${route}/plan`, environment_middleware_1.environmentRouteMiddleware, this.getPlan.bind(this));
            this.router.patch(`${route}/plans/:id`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.updateSubscriptionPlan.bind(this));
            // Customer subscription
            this.router.post(`${route}/plans/:planId/subscribe`, environment_middleware_1.environmentRouteMiddleware, this.subscribe.bind(this));
            // Subscription management
            this.router.post(`${route}/subscriptions/:id/cancel`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.cancelSubscription.bind(this));
            this.router.post(`${route}/subscriptions/:id/pause`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.pauseSubscription.bind(this));
            this.router.post(`${route}/subscriptions/:id/resume`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.resumeSubscription.bind(this));
            // Refunds
            this.router.post(`${route}/refund`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.refundPayment.bind(this));
            this.router.get(`${route}/get-refunds`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getRefunds.bind(this));
            this.router.get(`${route}/get-refund/:id`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getRefundById.bind(this));
            // Disputes
            this.router.post(`${route}/disputes/create`, environment_middleware_1.environmentRouteMiddleware, this.createDispute.bind(this));
            this.router.post(`${route}/disputes/:id/respond`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.submitDisputeResponse.bind(this));
            this.router.get(`${route}/disputes`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getDisputes.bind(this));
            // Payouts
            this.router.get(`${route}/merchant/payouts`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getPayouts.bind(this));
            this.router.post(`${route}/merchant/initiate-payouts`, environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.initiatePayout.bind(this));
        }
        // Live-only routes
        this.router.get("/v1/live/merchant/payout-status", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.getPayoutAccountStatus.bind(this));
        this.router.post("/v1/live/merchant/payout-account/onboarding-link", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.createOnboardingLink.bind(this));
        this.router.post("/v1/live/merchant/payout-account/update-link", environment_middleware_1.environmentRouteMiddleware, middleware_1.authenticate, this.createAccountUpdateLink.bind(this));
        this.router.get("/v1/get-provider-settings", middleware_1.authenticate, this.getProviderSettings.bind(this));
        this.router.patch("/v1/provider-settings", middleware_1.authenticate, this.updateProviderSettings.bind(this));
    }
    env(req) {
        if (req.pathEnvironment === "test")
            return prisma_1.Environment.TEST;
        if (req.pathEnvironment === "live")
            return prisma_1.Environment.LIVE;
        throw new Error("Request environment was not initialized");
    }
    async createPaymentIntent(req, res) {
        if (!req.merchant || !req.user) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const merchantId = req.merchant.id;
        // const pathEnv = req.pathEnvironment;
        // const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";
        const environment = this.env(req);
        const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0] ||
            req.socket.remoteAddress ||
            "";
        const rateIpKey = `rate:ip:create-intent:${ipAddress}`;
        const rateMerchantKey = `rate:merchant:${merchantId}:${environment}:create-intent`;
        // layer 1 - IP protection
        const ipAllowed = await this.redisClient.checkRateLimit(rateIpKey, 300, 60);
        if (!ipAllowed) {
            logger_1.SecurityLogger.rateLimitExceeded(ipAddress, "/create-intent");
            return res.status(429).json({
                error: "Too many requests",
            });
        }
        // layer 2 - Merchant protection
        const merchantAllowed = await this.redisClient.checkRateLimit(rateMerchantKey, 300, 60);
        if (!merchantAllowed) {
            logger_1.SecurityLogger.rateLimitExceeded(merchantId, "/create-intent");
            return res.status(429).json({
                error: "Merchant rate limit exceeded",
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
                environment,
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
                environment,
            });
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async createSubscriptionPlan(req, res) {
        if (!req.merchant) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const { name, description, amount, currency, interval, trialPeriodDays, setupFee, features, } = req.body;
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv === "live" ? prisma_1.Environment.LIVE : prisma_1.Environment.TEST;
        try {
            const plan = await this.subscriptionPlanService.createPlan({
                merchantId: req.merchant.id,
                name,
                description,
                amount,
                currency: currency || "EUR",
                interval,
                environment,
                trialPeriodDays,
                setupFee,
                features,
            });
            res.status(201).json({
                success: true,
                data: plan,
            });
        }
        catch (error) {
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async getSubscriptionPlans(req, res) {
        if (!req.merchant) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv === "live" ? prisma_1.Environment.LIVE : prisma_1.Environment.TEST;
        const includeInactive = req.query.includeInactive === "true";
        try {
            const plans = await this.subscriptionPlanService.getPlans(req.merchant.id, environment, includeInactive);
            return res.json({ success: true, environment: pathEnv, data: plans });
        }
        catch (error) {
            return res
                .status(400)
                .json({ success: false, environment: pathEnv, error: error.message });
        }
    }
    async getPlan(req, res) {
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv === "live" ? prisma_1.Environment.LIVE : prisma_1.Environment.TEST;
        const { planId } = req.query;
        if (typeof planId !== "string" || !planId) {
            return res.status(400).json({
                success: false,
                environment: pathEnv,
                error: "Plan ID is required",
            });
        }
        try {
            const plan = await this.subscriptionPlanService.getPlan(planId, environment);
            return res.json({
                success: true,
                environment: pathEnv,
                data: plan,
            });
        }
        catch (error) {
            return res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async updateSubscriptionPlan(req, res) {
        if (!req.merchant) {
            return res.status(403).json({
                error: "Merchant access required",
            });
        }
        const { id } = req.params;
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv === "live" ? prisma_1.Environment.LIVE : prisma_1.Environment.TEST;
        try {
            const plan = await this.subscriptionPlanService.updatePlan(id, req.merchant.id, environment, req.body);
            return res.json({
                success: true,
                environment: pathEnv,
                data: plan,
            });
        }
        catch (error) {
            return res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async subscribe(req, res) {
        const { planId } = req.params;
        const { paymentMethod, customerRef, customerEmail, paymentDetails } = req.body;
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv === "live" ? prisma_1.Environment.LIVE : prisma_1.Environment.TEST;
        const idempotencyKey = req.headers["idempotency-key"];
        if (!idempotencyKey) {
            return res.status(400).json({
                error: "Idempotency-Key header is required",
            });
        }
        try {
            const planLocator = await this.customerSubscriptionService.getPlanLocator(planId);
            if (!planLocator) {
                return res.status(404).json({
                    error: "Plan not found",
                });
            }
            if (planLocator.environment !== environment) {
                return res.status(404).json({
                    error: "Plan not found",
                });
            }
            const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0] ||
                req.socket.remoteAddress ||
                "";
            const deviceFingerprint = (0, helper_1.getDeviceFingerprintFromHeaders)(req);
            const userAgent = req.headers["user-agent"];
            const result = await this.idempotency.process(idempotencyKey, `${planLocator.merchantId}:${pathEnv}:subscribe:${planId}`, "/subscribe", req.body, () => this.customerSubscriptionService.createSubscription({
                planId,
                merchantUserId: planLocator.merchantUserId,
                customerRef,
                customerEmail,
                paymentMethod,
                paymentDetails,
                environment,
                ipAddress,
                userAgent,
                deviceFingerprint,
            }));
            return res.status(201).json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to subscribe to plan", {
                error: error.message,
                planId,
                environment,
            });
            return res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async cancelSubscription(req, res) {
        if (!req.merchant) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const { id } = req.params;
        const { cancelAtPeriodEnd = true } = req.body;
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv === "live" ? "LIVE" : "TEST";
        try {
            const result = await this.customerSubscriptionService.cancelSubscription(id, req.merchant.id, environment, cancelAtPeriodEnd);
            res.json({
                success: true,
                data: result,
            });
        }
        catch (error) {
            res.status(400).json({
                success: false,
                error: error.message,
            });
        }
    }
    async pauseSubscription(req, res) {
        if (!req.merchant) {
            return res.status(403).json({
                error: "Merchant access required",
            });
        }
        const { id } = req.params;
        const { reason, resumeAt } = req.body;
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv === "live" ? "LIVE" : "TEST";
        try {
            const result = await this.customerSubscriptionService.pauseSubscription(id, req.merchant.id, environment, reason, resumeAt ? new Date(resumeAt) : undefined);
            return res.json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            return res.status(400).json({
                success: false,
                environment: pathEnv,
                error: error.message,
            });
        }
    }
    async resumeSubscription(req, res) {
        if (!req.merchant) {
            return res.status(403).json({
                error: "Merchant access required",
            });
        }
        const { id } = req.params;
        const pathEnv = req.pathEnvironment;
        const environment = pathEnv === "live" ? "LIVE" : "TEST";
        try {
            const result = await this.customerSubscriptionService.resumeSubscription(id, req.merchant.id, environment);
            return res.json({
                success: true,
                environment: pathEnv,
                data: result,
            });
        }
        catch (error) {
            return res.status(400).json({
                success: false,
                environment: pathEnv,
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
        const rateIpKey = `rate:ip:confirm:${ipAddress}`;
        const ipAllowed = await this.redisClient.checkRateLimit(rateIpKey, 300, 60);
        if (!ipAllowed) {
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
        const rateIpKey = `rate:ip:process:${ipAddress}`;
        const ipAllowed = await this.redisClient.checkRateLimit(rateIpKey, 300, 60);
        if (!ipAllowed) {
            logger_1.SecurityLogger.rateLimitExceeded(ipAddress, "/process-payment");
            return res.status(429).json({
                error: "Too many requests",
            });
        }
        const idempotencyKey = req.headers["idempotency-key"];
        if (!idempotencyKey) {
            return res.status(400).json({
                error: "Idempotency-Key header is required",
            });
        }
        try {
            const { paymentMethod, cardLast4, cardBrand, senderBankName, senderAccountLast4, simulation, provider, stripePaymentMethodId, adyenPaymentMethod, } = req.body;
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
                provider,
                stripePaymentMethodId,
                adyenPaymentMethod,
                deviceFingerprint: (0, helper_1.getDeviceFingerprintFromHeaders)(req),
            }, pathEnv));
            if (result.status === "requires_action") {
                const r = result;
                return res.json({
                    success: true,
                    environment: pathEnv,
                    data: {
                        status: r.status,
                        provider: r.provider,
                        clientSecret: r.clientSecret,
                        actionPayload: r.actionPayload,
                    },
                });
            }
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
                    provider: result.provider,
                    recommendedFallbackProvider: result.recommendedFallbackProvider,
                    failureReason: result.failureReason,
                    failureCode: result.failureCode,
                    intelligence: result.intelligence,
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
    async getPayment(req, res) {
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
    async submitDisputeResponse(req, res) {
        if (!req.merchant) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const pathEnv = req.pathEnvironment;
        try {
            const disputeId = req.params.id;
            const { response, evidenceIds } = req.body;
            if (!response) {
                return res.status(400).json({ error: "response is required" });
            }
            const result = await this.disputeService.submitDisputeResponse(disputeId, req.merchant.id, { response, evidenceIds }, pathEnv);
            res.status(200).json({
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
    async getPayoutAccountStatus(req, res) {
        const merchantId = req.merchant?.id;
        const userId = req.user?.userId;
        const pathEnv = req.pathEnvironment;
        if (!userId || !merchantId)
            throw new Error("Merchant and User access required");
        if (pathEnv !== "live") {
            return res.status(400).json({
                error: "Stripe Connect account status is only available in live mode.",
            });
        }
        try {
            return res.json(await this.stripeConnectService.getConnectStatus(userId, merchantId));
        }
        catch (err) {
            return res.status(400).json({ message: err.message });
        }
    }
    async createOnboardingLink(req, res) {
        const merchantId = req.merchant?.id;
        const userId = req.user?.userId;
        const pathEnv = req.pathEnvironment;
        if (!userId || !merchantId)
            throw new Error("Merchant and User access required");
        if (pathEnv !== "live") {
            return res.status(400).json({
                error: "Stripe Connect onboarding is only available in live mode.",
            });
        }
        try {
            const url = await this.stripeConnectService.createOnboardingLink(userId, merchantId);
            return res.json({ url });
        }
        catch (err) {
            logger_1.Logger.error("createOnboardingLink failed", {
                merchantId,
                error: err.message,
            });
            return res.status(400).json({ message: err.message });
        }
    }
    async createAccountUpdateLink(req, res) {
        const merchantId = req.merchant?.id;
        const userId = req.user?.userId;
        const pathEnv = req.pathEnvironment;
        if (!userId || !merchantId) {
            throw new Error("Merchant and User access required");
        }
        if (pathEnv !== "live") {
            return res.status(400).json({
                error: "Stripe Connect account management is only available in live mode.",
            });
        }
        try {
            const url = await this.stripeConnectService.createAccountUpdateLink(userId, merchantId);
            return res.json({ url });
        }
        catch (err) {
            logger_1.Logger.error("createAccountUpdateLink failed", {
                merchantId,
                error: err.message,
            });
            return res.status(400).json({
                message: err.message,
            });
        }
    }
    async getPayouts(req, res) {
        const merchantId = req.merchant?.id;
        const userId = req.user?.userId;
        const pathEnv = req.pathEnvironment;
        if (!userId || !merchantId)
            throw new Error("Merchant and User access required");
        try {
            return res.json(await this.payoutService.getPayouts(userId, merchantId, pathEnv));
        }
        catch (err) {
            logger_1.Logger.error("getPayouts failed", { merchantId, error: err.message });
            return res.status(400).json({ message: err.message });
        }
    }
    async initiatePayout(req, res) {
        const merchantId = req.merchant?.id;
        const userId = req.user?.userId;
        if (!userId || !merchantId)
            throw new Error("Merchant and User access required");
        const pathEnv = req.pathEnvironment;
        const { amount } = req.body;
        if (amount === undefined || amount === null || amount === "") {
            return res.status(400).json({ message: "amount is required" });
        }
        try {
            const environment = pathEnv === "live" ? prisma_1.Environment.LIVE : prisma_1.Environment.TEST;
            const result = await this.payoutService.initiatePayout(userId, merchantId, {
                amount,
                environment,
            });
            return res.status(201).json(result);
        }
        catch (err) {
            logger_1.Logger.error("initiatePayout failed", { merchantId, error: err.message });
            if (err instanceof payout_service_1.PayoutOnboardingIncompleteError) {
                return res.status(422).json({
                    message: err.message,
                    code: "ONBOARDING_INCOMPLETE",
                });
            }
            if (err instanceof payout_service_1.InsufficientBalanceError) {
                return res.status(422).json({
                    message: err.message,
                    code: "INSUFFICIENT_BALANCE",
                });
            }
            return res.status(409).json({ message: err.message });
        }
    }
    async getProviderSettings(req, res) {
        if (!req.merchant || !req.user) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        try {
            const result = await this.paymentService.getProviderSettings(req.merchant.id, req.user.userId);
            return res.json({ success: true, data: result });
        }
        catch (error) {
            return res.status(400).json({ success: false, error: error.message });
        }
    }
    async updateProviderSettings(req, res) {
        if (!req.merchant || !req.user) {
            return res.status(403).json({ error: "Merchant access required" });
        }
        const { providerRoutingMode, preferredProvider, enabledProviders } = req.body;
        try {
            const result = await this.paymentService.updateProviderSettings(req.merchant.id, req.user.userId, { providerRoutingMode, preferredProvider, enabledProviders });
            return res.json({ success: true, data: result });
        }
        catch (error) {
            return res.status(400).json({ success: false, error: error.message });
        }
    }
}
exports.PaymentController = PaymentController;
