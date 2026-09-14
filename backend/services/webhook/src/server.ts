// backend/services/webhook/server.ts
import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cors from "cors";
import {
  configureAuditLogger,
  errorLogger,
  Logger,
  requestLogger,
} from "@shared/logger/logger";
import { PrismaClient } from "@shared/generated/prisma";
import {
  corsOptions,
  helmetConfig,
  requestTracing,
} from "@shared/middleware/security.middleware";
import { ShardRouter } from "@shared/database/shard-router";
import { WebhookConfigService } from "./service/webhook.config.service";
import { WebhookController } from "./controller/webhook.controller";
import { WebhookIngressController } from "./controller/webhook.ingress";
import { RedisClient } from "@shared/database/redis";
import { WebhookEventConsumer } from "./kafka/webhook.consumer";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
import { WebhookService } from "./service/webhook.service";
import { AuditService } from "@shared/logger/audit";
import { WebhookJobScheduler } from "./jobs/scheduler";
import { KafkaProducer } from "./kafka/producer";
import "@shared/types";

const prisma = new PrismaClient();

// load environment variables
dotenv.config();

// ==================== APP INITIALIZATION ====================
const app = express();
const PORT = process.env.WEBHOOKPORT || 3003;

let eventConsumer: WebhookEventConsumer;
let shardRouter: ShardRouter;
let redisClient: RedisClient;
let kafkaProducer: KafkaProducer;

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

    // ==================== KAFKA ====================
    const ENABLE_KAFKA = process.env.ENABLE_KAFKA === "true";

    if (ENABLE_KAFKA) {
      kafkaProducer = new KafkaProducer();

      try {
        await kafkaProducer.connect();
        Logger.info("Kafka producer connected");
      } catch (err) {
        Logger.warn("Kafka producer unavailable — running in degraded mode", {
          error: err,
        });
      }
    } else {
      Logger.warn("Kafka disabled — running in degraded mode");
    }

    const webhookService = new WebhookService(shardRouter, redisClient);
    const webhookConfigService = new WebhookConfigService(
      shardRouter,
      kafkaProducer,
    );
    const merchantWebhookController = new WebhookController(
      webhookConfigService,
      shardRouter,
      redisClient,
      webhookService,
    );

    if (ENABLE_KAFKA) {
      eventConsumer = new WebhookEventConsumer(
        shardRouter,
        redisClient,
        webhookService,
      );

      const kafkaConnected = await eventConsumer.connect();

      if (kafkaConnected) {
        await eventConsumer.subscribeToEvents();

        Logger.info("Kafka consumer connected and subscribed to events");
      } else {
        Logger.warn(
          "Kafka unavailable — webhook service running in degraded mode",
        );
      }
    }

    // ==================== SECURITY MIDDLEWARE (FIRST!) ====================
    // helmet - Security headers
    app.use(helmetConfig);

    // CORS - Whitelist origins
    app.use(cors(corsOptions));

    // body parsing with size limits (prevent DOS)
    app.use(express.json({ limit: "10kb" }));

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
    const auditService = new AuditService(shardRouter);
    configureAuditLogger(auditService);
    app.use("/api/webhook", merchantWebhookController.router);

    const webhookIngressController = new WebhookIngressController();
    app.use("/webhooks", webhookIngressController.router);

    // ==================== ERROR HANDLER ====================
    app.use(errorLogger);

    // ==================== START CRON JOB FOR RETRIES ====================
    const webhookJobScheduler = new WebhookJobScheduler(
      shardRouter,
      webhookService,
    );
    webhookJobScheduler.start();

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
  if (eventConsumer) await eventConsumer.disconnect();

  process.exit(0);
});

initializeService();
