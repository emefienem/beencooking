// backend/services/webhook/server.ts
import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cors from "cors";
import { errorLogger, Logger, requestLogger } from "@shared/logger/logger";
import { PrismaClient } from "@shared/generated/prisma";
import {
  corsOptions,
  helmetConfig,
  requestIdMiddleware,
  requestTracing,
} from "@shared/middleware/security.middleware";
import { ShardRouter } from "@shared/database/shard-router";
import { WebhookConfigService } from "./service/webhook.config.service";
import { WebhookController } from "./controller/webhook.controller";
import { WebhookIngressController } from "./controller/webhook.ingress";
import { RedisClient } from "@shared/database/redis";
import { WebhookEventConsumer } from "./consumer/webhook.consumer";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
import { WebhookService } from "./service/webhook.service";

const prisma = new PrismaClient();

// load environment variables
dotenv.config();

// ==================== APP INITIALIZATION ====================
const app = express();
const PORT = process.env.WEBHOOKPORT || 3003;

let eventConsumer: WebhookEventConsumer;
let shardRouter: ShardRouter;
let redisClient: RedisClient;
async function initializeService() {
  try {
    // initialize database shards
    shardRouter = new ShardRouter();
    Logger.info("Database shards initialized");

    redisClient = new RedisClient();

    const redisAvailable = await redisClient.connect();

    if (redisAvailable) {
      Logger.info("Redis client connected");
    } else {
      Logger.warn("Redis unavailable — service starting without Redis");
    }
    const ENABLE_KAFKA = process.env.ENABLE_KAFKA === "true";

    if (ENABLE_KAFKA) {
      eventConsumer = new WebhookEventConsumer(
        shardRouter,
        redisClient,
        process.env.KAFKA_BROKERS?.split(",") || ["localhost:9092"],
      );

      try {
        await eventConsumer.connect();
        await eventConsumer.subscribeToEvents();
        Logger.info("Kafka consumer connected and subscribed to events");
      } catch (error) {
        Logger.warn(
          "Kafka not available — webhook service running in degraded mode",
        );
        // Allow service to run without Kafka
      }
    } else {
      Logger.info(
        "Kafka disabled — webhook service running without event consumption",
      );
      Logger.info("Webhooks will only work via direct API calls");
    }

    // ==================== SECURITY MIDDLEWARE (FIRST!) ====================
    // helmet - Security headers
    app.use(helmetConfig);

    // request ID tracking
    app.use(requestIdMiddleware);

    // CORS - Whitelist origins
    app.use(cors(corsOptions));

    // body parsing with size limits (prevent DOS)
    app.use(express.json({ limit: "10kb" }));
    // app.use(
    //   express.json({
    //     limit: "10kb",
    //     verify: (req: any, _res, buf) => {
    //       req.rawBody = buf.toString("utf8");
    //     },
    //   })
    // );

    app.use(requestTracing);
    app.use(express.urlencoded({ extended: true, limit: "10kb" }));

    // request logging
    app.use(requestLogger);

    // health check
    app.get("/health", (req: Request, res: Response) => {
      res.json({
        status: "ok",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      });
    });

    await SystemFlagGuard.initialize();
    WebhookService.initialize(shardRouter, redisClient);
    const webhookConfigService = new WebhookConfigService(shardRouter);
    const merchantWebhookController = new WebhookController(
      webhookConfigService,
      shardRouter,
      redisClient,
    );
    app.use("/api/webhook", merchantWebhookController.router);

    const webhookIngressController = new WebhookIngressController(shardRouter);
    app.use("/webhooks", webhookIngressController.router);

    // Error handling
    // app.use(errorHandler);

    // ==================== ERROR HANDLER ====================
    app.use(errorLogger);

    // ==================== START CRON JOB FOR RETRIES ====================
    setInterval(async () => {
      try {
        await WebhookService.processRetries();
      } catch (err) {
        Logger.error("Webhook retry processor failed", err);
      }
    }, 60000);

    // Start server
    app.listen(PORT, () => {
      Logger.info(`Webhook Service running on port ${PORT}`);
      Logger.info(`📝 Environment: ${process.env.NODE_ENV || "development"}`);
      Logger.info(`🔒 Security: CORS, Helmet enabled`);
    });
  } catch (error) {
    Logger.error("Failed to initialize service", error);
    process.exit(1);
  }
}

// graceful shutdown
process.on("SIGTERM", async () => {
  Logger.info("SIGTERM received, shutting down gracefully");

  if (prisma) await prisma.$disconnect();

  process.exit(0);
});

initializeService();
