"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// backend/services/admin/src/server.ts
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const cors_1 = __importDefault(require("cors"));
const redis_1 = require("@shared/database/redis");
const logger_1 = require("@shared/logger/logger");
const security_middleware_1 = require("@shared/middleware/security.middleware");
const shard_router_1 = require("@shared/database/shard-router");
const admin_1 = require("./controller.ts/admin");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const audit_1 = require("@shared/logger/audit");
const admin_2 = require("./service/admin");
const dispute_service_1 = require("@shared/domain/payments/dispute.service");
const payment_event_service_1 = require("@shared/domain/payments/payment.event.service");
const payment_provider_registry_1 = require("@shared/domain/payments/providers/payment-provider.registry");
const admin_auth_service_1 = require("./service/admin.auth.service");
require("@shared/types");
// load environment variables
dotenv_1.default.config();
// ==================== APP INITIALIZATION ====================
const app = (0, express_1.default)();
const PORT = process.env.ADMINPORT || 3006;
// Initialize connections
let redisClient;
let shardRouter;
async function initializeService() {
    try {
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
        system_flag_guard_1.SystemFlagGuard.initialize();
        const auditService = new audit_1.AuditService(shardRouter);
        (0, logger_1.configureAuditLogger)(auditService);
        const eventService = new payment_event_service_1.PaymentEventService(shardRouter);
        const disputeService = new dispute_service_1.DisputeService(shardRouter, redisClient, eventService);
        const providerRegistry = new payment_provider_registry_1.PaymentProviderRegistry();
        const adminService = new admin_2.AdminService(shardRouter, redisClient, disputeService, providerRegistry);
        const adminAuthService = new admin_auth_service_1.AdminAuthService(redisClient);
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
        // Health check
        app.get("/health", (req, res) => {
            res.json({
                status: "ok",
                timestamp: new Date().toISOString(),
                uptime: process.uptime(),
            });
        });
        // Routes
        const adminController = new admin_1.AdminController(shardRouter, redisClient, adminService, disputeService, eventService, adminAuthService, providerRegistry);
        app.use("/api/admin", adminController.router);
        // ==================== ERROR HANDLER ====================
        app.use(logger_1.errorLogger);
        // Start server
        app.listen(PORT, () => {
            logger_1.Logger.info(`Admin Service running on port ${PORT}`);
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
    if (redisClient)
        await redisClient.disconnect();
    process.exit(0);
});
initializeService();
