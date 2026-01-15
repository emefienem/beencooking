"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// backend/services/analytics/server.ts
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const cors_1 = __importDefault(require("cors"));
const analytics_1 = require("./controller/analytics");
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
const security_middleware_1 = require("@shared/middleware/security.middleware");
const shard_router_1 = require("@shared/database/shard-router");
const prisma = new prisma_1.PrismaClient();
// load environment variables
dotenv_1.default.config();
// ==================== APP INITIALIZATION ====================
const app = (0, express_1.default)();
const PORT = process.env.ANALYTICSPORT || 3005;
let shardRouter;
async function initializeService() {
    try {
        // initialize database shards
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
        app.use(logger_1.requestLogger);
        // health check
        app.get("/health", (req, res) => {
            res.json({
                status: "ok",
                timestamp: new Date().toISOString(),
                uptime: process.uptime(),
            });
        });
        // Routes
        const analyticsController = new analytics_1.AnalyticsController(shardRouter);
        app.use("/api/analytics", analyticsController.router);
        // Error handling
        // app.use(errorHandler);
        // ==================== ERROR HANDLER ====================
        app.use(logger_1.errorLogger);
        // Start server
        app.listen(PORT, () => {
            logger_1.Logger.info(`Analytics Service running on port ${PORT}`);
            logger_1.Logger.info(`📝 Environment: ${process.env.NODE_ENV || "development"}`);
            logger_1.Logger.info(`🔒 Security: CORS, Helmet enabled`);
        });
        // Start background aggregation job
        startAggregationJob();
    }
    catch (error) {
        logger_1.Logger.error("Failed to initialize service", error);
        process.exit(1);
    }
}
async function startAggregationJob() {
    logger_1.Logger.info("Starting analytics aggregation job");
    while (true) {
        try {
            await aggregateMetrics();
            await new Promise((resolve) => setTimeout(resolve, 60000)); // run every minute
        }
        catch (error) {
            logger_1.Logger.error("Aggregation job error", error);
            await new Promise((resolve) => setTimeout(resolve, 60000));
        }
    }
}
async function aggregateMetrics() {
    // aggregate daily metrics
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const merchants = await prisma.merchant.findMany({
        select: { id: true },
    });
    for (const merchant of merchants) {
        try {
            // calculate daily metrics
            const dailyStats = await prisma.transaction.aggregate({
                where: {
                    merchantId: merchant.id,
                    // environment,
                    createdAt: { gte: today },
                },
                _sum: {
                    amount: true,
                    fee: true,
                    netAmount: true,
                },
                _count: true,
            });
            // store aggregated metrics (you'd have a separate analytics table)
            logger_1.Logger.debug("Daily metrics aggregated", {
                merchantId: merchant.id,
                revenue: dailyStats._sum.amount,
                count: dailyStats._count,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to aggregate metrics for merchant", {
                merchantId: merchant.id,
                error,
            });
        }
    }
}
// graceful shutdown
process.on("SIGTERM", async () => {
    logger_1.Logger.info("SIGTERM received, shutting down gracefully");
    if (prisma)
        await prisma.$disconnect();
    process.exit(0);
});
initializeService();
