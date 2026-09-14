"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// backend/services/payment/src/server.ts
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const cors_1 = __importDefault(require("cors"));
const producer_1 = require("./kafka/producer");
const consumer_1 = require("./kafka/consumer");
const redis_1 = require("@shared/database/redis");
const shard_router_1 = require("@shared/database/shard-router");
const payment_1 = require("./controller/payment");
const distributed_lock_1 = require("./middleware/distributed-lock");
const logger_1 = require("@shared/logger/logger");
const security_middleware_1 = require("@shared/middleware/security.middleware");
const maintenance_middleware_1 = require("@shared/middleware/maintenance.middleware");
const scheduler_1 = require("./jobs/scheduler");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const risk_service_1 = require("./risk/risk.service");
const stripe_webhook_controller_1 = require("./controller/stripe-webhook.controller");
const stripe_service_1 = require("@shared/domain/payments/stripe.service");
const payment_service_1 = require("./service/payment.service");
const refund_service_1 = require("./service/refund.service");
const dispute_service_1 = require("@shared/domain/payments/dispute.service");
const audit_1 = require("@shared/logger/audit");
const subscription_plan_service_1 = require("./service/subscription-plan.service");
const customer_subscription_service_1 = require("./service/customer-subscription.service");
const subscription_consumer_1 = require("./kafka/subscription.consumer");
const payment_event_service_1 = require("@shared/domain/payments/payment.event.service");
const payout_service_1 = require("./service/payout.service");
const stripe_connect_service_1 = require("@shared/domain/payments/stripe-connect.service");
const product_service_1 = require("./service/product.service");
const product_1 = require("./controller/product");
const outbox_worker_1 = require("./jobs/outbox.worker");
const payment_provider_registry_1 = require("@shared/domain/payments/providers/payment-provider.registry");
const stripe_gateway_1 = require("@shared/domain/payments/providers/stripe.gateway");
const adyen_gateway_1 = require("@shared/domain/payments/providers/adyen.gateway");
const adyen_service_1 = require("@shared/domain/payments/adyen.service");
const adyen_webhook_controller_1 = require("./controller/adyen-webhook.controller");
const domain_events_1 = require("@shared/domain/events/domain.events");
require("@shared/types");
// load environment variables
dotenv_1.default.config();
// ==================== APP INITIALIZATION ====================
const app = (0, express_1.default)();
const PORT = process.env.PAYPORT || 3002;
let kafkaProducer;
let kafkaConsumer;
let subscriptionConsumer;
let redisClient;
let shardRouter;
async function initializeService() {
    try {
        shardRouter = new shard_router_1.ShardRouter();
        logger_1.Logger.info("Database shards initialized");
        // ==================== REDIS ====================
        redisClient = new redis_1.RedisClient();
        const redisAvailable = await redisClient.connect();
        if (redisAvailable) {
            logger_1.Logger.info("Redis client connected");
        }
        else {
            logger_1.Logger.warn("Redis unavailable — service starting without Redis");
        }
        // ==================== KAFKA ====================
        const ENABLE_KAFKA = process.env.ENABLE_KAFKA === "true";
        if (ENABLE_KAFKA) {
            kafkaProducer = new producer_1.KafkaProducer();
            try {
                await kafkaProducer.connect();
                logger_1.Logger.info("Kafka producer connected");
            }
            catch (err) {
                logger_1.Logger.warn("Kafka producer unavailable — running in degraded mode", {
                    error: err,
                });
            }
        }
        else {
            logger_1.Logger.warn("Kafka disabled — running in degraded mode");
        }
        // ==================== STRIPE ====================
        const stripeService = new stripe_service_1.StripeService(process.env.STRIPE_SECRET_KEY);
        const providerRegistry = new payment_provider_registry_1.PaymentProviderRegistry();
        providerRegistry.register(new stripe_gateway_1.StripePaymentGateway(stripeService));
        if (process.env.ADYEN_API_KEY) {
            const adyenService = new adyen_service_1.AdyenService(process.env.ADYEN_API_KEY, process.env.ADYEN_ENVIRONMENT ?? "test", process.env.ADYEN_LIVE_URL_PREFIX);
            providerRegistry.register(new adyen_gateway_1.AdyenPaymentGateway(adyenService));
            logger_1.Logger.info("Adyen gateway registered");
        }
        else {
            logger_1.Logger.warn("ADYEN_API_KEY not set — Adyen disabled, Stripe-only");
        }
        // ==================== DOMAIN SERVICES ====================
        const eventService = new payment_event_service_1.PaymentEventService(shardRouter);
        const productService = new product_service_1.ProductService(shardRouter, redisClient);
        const paymentService = new payment_service_1.PaymentService(shardRouter, redisClient, kafkaProducer, stripeService, eventService, productService, providerRegistry);
        const refundService = new refund_service_1.RefundService(shardRouter, redisClient, kafkaProducer, providerRegistry, eventService);
        const disputeService = new dispute_service_1.DisputeService(shardRouter, redisClient, eventService);
        const customerSubscriptionService = new customer_subscription_service_1.CustomerSubscriptionService(shardRouter, redisClient, paymentService);
        const subscriptionPlanService = new subscription_plan_service_1.SubscriptionPlanService(shardRouter, redisClient, productService);
        const payoutService = new payout_service_1.PayoutService(shardRouter, redisClient, kafkaProducer, stripeService, eventService);
        const stripeConnectService = new stripe_connect_service_1.StripeConnectService(stripeService, shardRouter, process.env.APP_URL);
        // ==================== KAFKA CONSUMERS ====================
        if (ENABLE_KAFKA) {
            kafkaConsumer = new consumer_1.KafkaConsumer(shardRouter, redisClient);
            subscriptionConsumer = new subscription_consumer_1.SubscriptionEventConsumer(customerSubscriptionService);
            const kafkaConnected = await kafkaConsumer.connect();
            if (kafkaConnected) {
                logger_1.Logger.info("Kafka consumer connected");
            }
            else {
                logger_1.Logger.warn("Kafka consumer unavailable — running in degraded mode");
            }
        }
        // ==================== CONTROLLERS ====================
        const paymentController = new payment_1.PaymentController(kafkaProducer, redisClient, shardRouter, paymentService, refundService, disputeService, subscriptionPlanService, customerSubscriptionService, stripeService, payoutService, stripeConnectService);
        const stripeWebhookController = new stripe_webhook_controller_1.StripeWebhookController(stripeService, paymentService, refundService, disputeService, process.env.STRIPE_WEBHOOK_SECRET, payoutService, stripeConnectService);
        const adyenWebhookController = new adyen_webhook_controller_1.AdyenWebhookController(refundService, paymentService, disputeService, process.env.ADYEN_HMAC_KEY);
        const productController = new product_1.ProductController(productService);
        const auditService = new audit_1.AuditService(shardRouter);
        (0, logger_1.configureAuditLogger)(auditService);
        // ==================== SECURITY MIDDLEWARE (FIRST!) ====================
        // helmet - Security headers
        app.use(security_middleware_1.helmetConfig);
        app.use((0, cors_1.default)(security_middleware_1.corsOptions));
        app.use(security_middleware_1.requestTracing);
        app.use("/api/stripe/webhook", express_1.default.raw({ type: "application/json" }), stripeWebhookController.router);
        app.use("/api/adyen/webhook", express_1.default.json(), adyenWebhookController.router);
        // body parsing with size limits (prevent DOS)
        app.use(express_1.default.json({ limit: "10kb" }));
        app.use(express_1.default.urlencoded({ extended: true, limit: "10kb" }));
        app.use(maintenance_middleware_1.maintenanceMiddleware);
        app.use((0, distributed_lock_1.distributedLock)(redisClient));
        app.use(security_middleware_1.preventCardLogging);
        app.use(logger_1.requestLogger);
        // health check
        app.get("/health", (req, res) => {
            res.json({
                status: "ok",
                timestamp: new Date().toISOString(),
                uptime: process.uptime(),
            });
        });
        await system_flag_guard_1.SystemFlagGuard.initialize();
        risk_service_1.RiskScoringService.initialize(shardRouter, redisClient);
        // routes
        app.use("/api/payments", paymentController.router);
        app.use("/api/payments", productController.router);
        // ==================== ERROR HANDLER ====================
        app.use(logger_1.errorLogger);
        // Start server
        app.listen(PORT, () => {
            logger_1.Logger.info(`Payment Service running on port ${PORT}`);
            logger_1.Logger.info(`📝 Environment: ${process.env.NODE_ENV || "development"}`);
            logger_1.Logger.info(`🔒 Security: CORS, Helmet enabled`);
        });
        const jobScheduler = new scheduler_1.PaymentJobScheduler(shardRouter, refundService, customerSubscriptionService, payoutService);
        jobScheduler.start();
        if (ENABLE_KAFKA && kafkaProducer) {
            const outboxWorker = new outbox_worker_1.OutboxWorker(shardRouter, kafkaProducer);
            outboxWorker.start();
        }
    }
    catch (error) {
        logger_1.Logger.error(error);
        process.exit(1);
    }
    setInterval(() => {
        system_flag_guard_1.SystemFlagGuard.refresh();
    }, 60000);
    domain_events_1.DomainEvents.on("system.flag.changed", async () => {
        await system_flag_guard_1.SystemFlagGuard.refresh();
    });
}
// graceful shutdown
process.on("SIGTERM", async () => {
    logger_1.Logger.info("SIGTERM received, shutting down gracefully");
    if (kafkaProducer)
        await kafkaProducer.disconnect();
    if (kafkaConsumer)
        await kafkaConsumer.disconnect();
    if (redisClient)
        await redisClient.disconnect();
    if (shardRouter)
        await shardRouter.disconnectAll();
    process.exit(0);
});
process.on("SIGINT", async () => {
    logger_1.Logger.info("SIGINT received, shutting down gracefully");
    if (kafkaProducer)
        await kafkaProducer.disconnect();
    if (kafkaConsumer)
        await kafkaConsumer.disconnect();
    if (redisClient)
        await redisClient.disconnect();
    if (shardRouter)
        await shardRouter.disconnectAll();
    process.exit(0);
});
initializeService();
