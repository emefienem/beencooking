"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// backend/services/merchant/src/server.ts
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const cors_1 = __importDefault(require("cors"));
const redis_1 = require("@shared/database/redis");
const shard_router_1 = require("@shared/database/shard-router");
const merchant_1 = require("./controller/merchant");
const logger_1 = require("@shared/logger/logger");
const security_middleware_1 = require("@shared/middleware/security.middleware");
const handler_1 = require("./events/handler");
const audit_1 = require("@shared/logger/audit");
const kycService_1 = __importDefault(require("./service/kycService"));
const document_service_1 = require("./service/document.service");
const merchant_service_1 = require("./service/merchant.service");
const cache_service_1 = require("@shared/database/cache-service");
// load environment variables
dotenv_1.default.config();
// ==================== APP INITIALIZATION ====================
const app = (0, express_1.default)();
const PORT = process.env.MERCHPORT || 3004;
let redisClient;
let shardRouter;
let merchantService;
let auditService;
let kycService;
let documentService;
let cacheService;
async function initializeService() {
    try {
        // initialize database shards
        shardRouter = new shard_router_1.ShardRouter();
        logger_1.Logger.info("Database shards initialized");
        // initialize Redis
        redisClient = new redis_1.RedisClient();
        const redisAvailable = await redisClient.connect();
        if (redisAvailable) {
            logger_1.Logger.info("Redis client connected");
        }
        else {
            logger_1.Logger.warn("Redis unavailable — service starting without Redis");
        }
        cacheService = new cache_service_1.CacheService(redisClient, shardRouter);
        merchantService = new merchant_service_1.MerchantService(shardRouter, cacheService);
        auditService = new audit_1.AuditService(shardRouter);
        kycService = new kycService_1.default(shardRouter);
        documentService = new document_service_1.DocumentService(shardRouter);
        (0, logger_1.configureAuditLogger)(auditService);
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
        // routes
        const merchantController = new merchant_1.MerchantController(redisClient, shardRouter, merchantService, kycService, auditService, documentService);
        app.use("/api/merchant", merchantController.router);
        try {
            (0, handler_1.registerEventHandlers)(merchantService);
            logger_1.Logger.info("Domain event handlers registered");
        }
        catch (error) {
            logger_1.Logger.error("Domain event handlers could not be registered", error);
        }
        // ==================== ERROR HANDLER ====================
        app.use(logger_1.errorLogger);
        // Start server
        app.listen(PORT, () => {
            logger_1.Logger.info(`Merchant Service running on port ${PORT}`);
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
    //   if (redisClient) await redisClient.disconnect();
    if (shardRouter)
        await shardRouter.disconnectAll();
    process.exit(0);
});
initializeService();
