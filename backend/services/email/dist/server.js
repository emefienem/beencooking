"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// backend/services/email/src/server.ts
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const cors_1 = __importDefault(require("cors"));
const shard_router_1 = require("@shared/database/shard-router");
const logger_1 = require("@shared/logger/logger");
const security_middleware_1 = require("@shared/middleware/security.middleware");
const audit_1 = require("@shared/logger/audit");
const email_provider_1 = require("./service/email.provider");
const email_service_1 = require("./service/email.service");
const email_consumer_1 = require("./consumer/email.consumer");
require("@shared/types");
// load environment variables
dotenv_1.default.config();
// ==================== APP INITIALIZATION ====================
const app = (0, express_1.default)();
const PORT = process.env.EMAILPORT || 3007;
let shardRouter;
let auditService;
async function initializeService() {
    try {
        // initialize database shards
        shardRouter = new shard_router_1.ShardRouter();
        logger_1.Logger.info("Database shards initialized");
        auditService = new audit_1.AuditService(shardRouter);
        (0, logger_1.configureAuditLogger)(auditService);
        const emailProvider = new email_provider_1.ResendEmailProvider(process.env.RESEND_API_KEY);
        const emailService = new email_service_1.EmailService(shardRouter, emailProvider);
        const ENABLE_KAFKA = process.env.ENABLE_KAFKA === "true";
        if (ENABLE_KAFKA) {
            const emailConsumer = new email_consumer_1.EmailEventConsumer(shardRouter, emailService);
            const kafkaConnected = await emailConsumer.connect();
            if (kafkaConnected) {
                await emailConsumer.subscribeToEvents();
                logger_1.Logger.info("Email Kafka consumer connected and subscribed to events");
            }
            else {
                logger_1.Logger.warn("Kafka unavailable — email service running in degraded mode");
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
        // ==================== ERROR HANDLER ====================
        app.use(logger_1.errorLogger);
        // Start server
        app.listen(PORT, () => {
            logger_1.Logger.info(`Email Service running on port ${PORT}`);
            logger_1.Logger.info(`📝 Environment: ${process.env.NODE_ENV || "development"}`);
            logger_1.Logger.info(`🔒 Security: CORS, Helmet enabled`);
        });
    }
    catch (error) {
        logger_1.Logger.error(error);
        process.exit(1);
    }
}
// graceful shutdown
process.on("SIGTERM", async () => {
    logger_1.Logger.info("SIGTERM received, shutting down gracefully");
    //   if (redisClient) await redisClient.disconnect();
    if (shardRouter)
        await shardRouter.disconnectAll();
    process.exit(0);
});
process.on("SIGINT", async () => {
    logger_1.Logger.info("SIGINT received, shutting down gracefully");
    if (shardRouter)
        await shardRouter.disconnectAll();
    process.exit(0);
});
initializeService();
