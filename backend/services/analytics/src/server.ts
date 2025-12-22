// backend/services/analytics/server.ts
import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cors from "cors";
import { AnalyticsController } from "./controller/analytics";
import { errorLogger, Logger, requestLogger } from "@shared/logger/logger";
import { Environment, PrismaClient } from "@shared/generated/prisma";
import {
  corsOptions,
  helmetConfig,
  requestIdMiddleware,
  requestTracing,
} from "@shared/middleware/security.middleware";
import { ShardRouter } from "@shared/database/shard-router";

const prisma = new PrismaClient();

// load environment variables
dotenv.config();

// ==================== APP INITIALIZATION ====================
const app = express();
const PORT = process.env.ANALYTICSPORT || 3005;

let shardRouter: ShardRouter;
async function initializeService() {
  try {
    // initialize database shards
    shardRouter = new ShardRouter();
    Logger.info("Database shards initialized");
    // ==================== SECURITY MIDDLEWARE (FIRST!) ====================
    // helmet - Security headers
    app.use(helmetConfig);

    // request ID tracking
    app.use(requestIdMiddleware);

    // CORS - Whitelist origins
    app.use(cors(corsOptions));

    // body parsing with size limits (prevent DOS)
    app.use(express.json({ limit: "10kb" }));
    app.use(requestTracing);
    app.use(express.urlencoded({ extended: true, limit: "10kb" }));

    app.use(requestLogger);
    // health check
    app.get("/health", (req: Request, res: Response) => {
      res.json({
        status: "ok",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      });
    });

    // Routes
    const analyticsController = new AnalyticsController(shardRouter);
    app.use("/api/analytics", analyticsController.router);

    // Error handling
    // app.use(errorHandler);

    // ==================== ERROR HANDLER ====================
    app.use(errorLogger);

    // Start server
    app.listen(PORT, () => {
      Logger.info(`Analytics Service running on port ${PORT}`);
      Logger.info(`📝 Environment: ${process.env.NODE_ENV || "development"}`);
      Logger.info(`🔒 Security: CORS, Helmet enabled`);
    });

    // Start background aggregation job
    startAggregationJob();
  } catch (error) {
    Logger.error("Failed to initialize service", error);
    process.exit(1);
  }
}

async function startAggregationJob() {
  Logger.info("Starting analytics aggregation job");

  while (true) {
    try {
      await aggregateMetrics();
      await new Promise((resolve) => setTimeout(resolve, 60000)); // run every minute
    } catch (error) {
      Logger.error("Aggregation job error", error);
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
      Logger.debug("Daily metrics aggregated", {
        merchantId: merchant.id,
        revenue: dailyStats._sum.amount,
        count: dailyStats._count,
      });
    } catch (error) {
      Logger.error("Failed to aggregate metrics for merchant", {
        merchantId: merchant.id,
        error,
      });
    }
  }
}

// graceful shutdown
process.on("SIGTERM", async () => {
  Logger.info("SIGTERM received, shutting down gracefully");

  if (prisma) await prisma.$disconnect();

  process.exit(0);
});

initializeService();
