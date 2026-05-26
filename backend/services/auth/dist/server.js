"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// backend/services/auth/server.ts
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const cors_1 = __importDefault(require("cors"));
const producer_1 = require("./kafka/producer");
const redis_1 = require("@shared/database/redis");
const auth_1 = require("./controller/auth");
const logger_1 = require("@shared/logger/logger");
// middleware imports
const security_middleware_1 = require("@shared/middleware/security.middleware");
const shard_router_1 = require("@shared/database/shard-router");
// load environment variables
dotenv_1.default.config();
// ==================== APP INITIALIZATION ====================
const app = (0, express_1.default)();
const PORT = process.env.AUTHPORT || 3001;
// Initialize connections
let kafkaProducer;
let redisClient;
let shardRouter;
async function initializeService() {
    try {
        // initialize Kafka
        const ENABLE_KAFKA = process.env.ENABLE_KAFKA === "true";
        if (ENABLE_KAFKA) {
            kafkaProducer = new producer_1.KafkaProducer();
            try {
                await kafkaProducer.connect();
                logger_1.Logger.info("Kafka producer connected");
            }
            catch (err) {
                console.warn("Kafka not available — running in degraded mode");
            }
        }
        else {
            console.warn("Kafka disabled — running in degraded mode");
        }
        // initialize Redis
        redisClient = new redis_1.RedisClient();
        const redisAvailable = await redisClient.connect();
        if (redisAvailable) {
            logger_1.Logger.info("Redis client connected");
        }
        else {
            logger_1.Logger.warn("Redis unavailable — service starting without Redis");
        }
        shardRouter = new shard_router_1.ShardRouter();
        logger_1.Logger.info("Database shards initialized");
        // ==================== SECURITY MIDDLEWARE (FIRST!) ====================
        // helmet - Security headers
        app.use(security_middleware_1.helmetConfig);
        // request ID tracking
        app.use(security_middleware_1.requestIdMiddleware);
        // CORS - Whitelist origins
        app.use((0, cors_1.default)(security_middleware_1.corsOptions));
        // body parsing with size limits (prevent DOS)
        app.use(express_1.default.json({ limit: "10kb" }));
        app.use(security_middleware_1.requestTracing);
        app.use(express_1.default.urlencoded({ extended: true, limit: "10kb" }));
        // prevent card data from being logged
        // app.use(preventCardLogging);
        // request logging
        app.use(logger_1.requestLogger);
        // Health check
        app.get("/health", (req, res) => {
            res.json({
                status: "ok",
                timestamp: new Date().toISOString(),
                uptime: process.uptime(),
            });
        });
        // Routes
        const authController = new auth_1.AuthController(kafkaProducer, redisClient, shardRouter);
        app.use("/api/auth", authController.router);
        // Error handling
        // app.use(errorHandler);
        // ==================== ERROR HANDLER ====================
        app.use(logger_1.errorLogger);
        // Start server
        app.listen(PORT, () => {
            logger_1.Logger.info(`Auth Service running on port ${PORT}`);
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
    if (kafkaProducer)
        await kafkaProducer.disconnect();
    if (redisClient)
        await redisClient.disconnect();
    process.exit(0);
});
initializeService();
