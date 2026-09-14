"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// backend/services/webhook/server.ts
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const cors_1 = __importDefault(require("cors"));
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
const security_middleware_1 = require("@shared/middleware/security.middleware");
const shard_router_1 = require("@shared/database/shard-router");
const webhook_config_service_1 = require("./service/webhook.config.service");
const webhook_controller_1 = require("./controller/webhook.controller");
const webhook_ingress_1 = require("./controller/webhook.ingress");
const redis_1 = require("@shared/database/redis");
const webhook_consumer_1 = require("./kafka/webhook.consumer");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const webhook_service_1 = require("./service/webhook.service");
const audit_1 = require("@shared/logger/audit");
const scheduler_1 = require("./jobs/scheduler");
const producer_1 = require("./kafka/producer");
require("@shared/types");
const prisma = new prisma_1.PrismaClient();
// load environment variables
dotenv_1.default.config();
// ==================== APP INITIALIZATION ====================
const app = (0, express_1.default)();
const PORT = process.env.WEBHOOKPORT || 3003;
let eventConsumer;
let shardRouter;
let redisClient;
let kafkaProducer;
async function initializeService() {
    try {
        // initialize database shards
        shardRouter = new shard_router_1.ShardRouter();
        logger_1.Logger.info("Database shards initialized");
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
        const webhookService = new webhook_service_1.WebhookService(shardRouter, redisClient);
        const webhookConfigService = new webhook_config_service_1.WebhookConfigService(shardRouter, kafkaProducer);
        const merchantWebhookController = new webhook_controller_1.WebhookController(webhookConfigService, shardRouter, redisClient, webhookService);
        if (ENABLE_KAFKA) {
            eventConsumer = new webhook_consumer_1.WebhookEventConsumer(shardRouter, redisClient, webhookService);
            const kafkaConnected = await eventConsumer.connect();
            if (kafkaConnected) {
                await eventConsumer.subscribeToEvents();
                logger_1.Logger.info("Kafka consumer connected and subscribed to events");
            }
            else {
                logger_1.Logger.warn("Kafka unavailable — webhook service running in degraded mode");
            }
        }
        // ==================== SECURITY MIDDLEWARE (FIRST!) ====================
        // helmet - Security headers
        app.use(security_middleware_1.helmetConfig);
        // CORS - Whitelist origins
        app.use((0, cors_1.default)(security_middleware_1.corsOptions));
        // body parsing with size limits (prevent DOS)
        app.use(express_1.default.json({ limit: "10kb" }));
        app.use(security_middleware_1.requestTracing);
        app.use(express_1.default.urlencoded({ extended: true, limit: "10kb" }));
        // request logging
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
        const auditService = new audit_1.AuditService(shardRouter);
        (0, logger_1.configureAuditLogger)(auditService);
        app.use("/api/webhook", merchantWebhookController.router);
        const webhookIngressController = new webhook_ingress_1.WebhookIngressController();
        app.use("/webhooks", webhookIngressController.router);
        // ==================== ERROR HANDLER ====================
        app.use(logger_1.errorLogger);
        // ==================== START CRON JOB FOR RETRIES ====================
        const webhookJobScheduler = new scheduler_1.WebhookJobScheduler(shardRouter, webhookService);
        webhookJobScheduler.start();
        // Start server
        app.listen(PORT, () => {
            logger_1.Logger.info(`Webhook Service running on port ${PORT}`);
            logger_1.Logger.info(`📝 Environment: ${process.env.NODE_ENV || "development"}`);
            logger_1.Logger.info(`🔒 Security: CORS, Helmet enabled`);
        });
    }
    catch (error) {
        logger_1.Logger.error("Failed to initialize service", error);
        process.exit(1);
    }
}
// graceful shutdown
process.on("SIGTERM", async () => {
    logger_1.Logger.info("SIGTERM received, shutting down gracefully");
    if (prisma)
        await prisma.$disconnect();
    if (eventConsumer)
        await eventConsumer.disconnect();
    process.exit(0);
});
initializeService();
