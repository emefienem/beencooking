// backend/services/payment/src/server.ts
import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cors from "cors";
import { KafkaProducer } from "./kafka/producer";
import { KafkaConsumer } from "./kafka/consumer";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { PaymentController } from "./controller/payment";
import { distributedLock } from "./middleware/distributed-lock";
import { Logger, errorLogger, requestLogger } from "@shared/logger/logger";
import {
  corsOptions,
  helmetConfig,
  preventCardLogging,
  requestIdMiddleware,
  requestTracing,
} from "@shared/middleware/security.middleware";
import { maintenanceMiddleware } from "@shared/middleware/maintenance.middleware";
import { PaymentJobScheduler } from "./jobs/scheduler";

// load environment variables
dotenv.config();

// ==================== APP INITIALIZATION ====================
const app = express();
const PORT = process.env.PAYPORT || 3002;

let kafkaProducer: KafkaProducer;
let kafkaConsumer: KafkaConsumer;
let redisClient: RedisClient;
let shardRouter: ShardRouter;

async function initializeService() {
  try {
    // initialize database shards
    shardRouter = new ShardRouter();
    Logger.info("Database shards initialized");

    // initialize Redis
    redisClient = new RedisClient();

    const redisAvailable = await redisClient.connect();

    if (redisAvailable) {
      Logger.info("Redis client connected");
    } else {
      Logger.warn("Redis unavailable — service starting without Redis");
    }

    // initialize Kafka
    const ENABLE_KAFKA = process.env.ENABLE_KAFKA === "true";
    if (ENABLE_KAFKA) {
      kafkaProducer = new KafkaProducer();
      try {
        await kafkaProducer.connect();
        Logger.info("Kafka producer connected");
      } catch (err) {
        console.warn("Kafka not available — running in degraded mode");
      }
    } else {
      console.warn("Kafka disabled — running in degraded mode");
    }
    // kafkaProducer = new KafkaProducer();
    // await kafkaProducer.connect();
    // Logger.info("Kafka producer connected");

    if (ENABLE_KAFKA) {
      kafkaConsumer = new KafkaConsumer(shardRouter, redisClient);
      try {
        await kafkaConsumer.connect();
        // await kafkaConsumer.subscribe(["risk.scores", "merchant.tier.updated"]);
        Logger.info("Kafka consumer connected");
      } catch (err) {
        console.warn("Kafka not available — running in degraded mode");
      }
    } else {
      console.warn("Kafka disabled — running in degraded mode");
    }

    // kafkaConsumer = new KafkaConsumer(shardRouter, redisClient);
    // await kafkaConsumer.connect();
    // await kafkaConsumer.subscribe(["risk.scores", "merchant.tier.updated"]);
    // Logger.info("Kafka consumer connected");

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
    app.use(maintenanceMiddleware);
    app.use(distributedLock(redisClient));

    // prevent card data from being logged
    app.use(preventCardLogging);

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

    // routes
    const paymentController = new PaymentController(
      kafkaProducer,
      redisClient,
      shardRouter,
    );
    app.use("/api/payments", paymentController.router);

    // ==================== ERROR HANDLER ====================
    app.use(errorLogger);
    const jobScheduler = new PaymentJobScheduler(shardRouter);
    jobScheduler.start();

    // Start server
    app.listen(PORT, () => {
      Logger.info(`Payment Service running on port ${PORT}`);
      Logger.info(`📝 Environment: ${process.env.NODE_ENV || "development"}`);
      Logger.info(`🔒 Security: CORS, Helmet enabled`);
    });
  } catch (error: any) {
    Logger.error(error);
    process.exit(1);
  }
}

// graceful shutdown
process.on("SIGTERM", async () => {
  Logger.info("SIGTERM received, shutting down gracefully");

  if (kafkaProducer) await kafkaProducer.disconnect();
  if (kafkaConsumer) await kafkaConsumer.disconnect();
  if (redisClient) await redisClient.disconnect();
  if (shardRouter) await shardRouter.disconnectAll();

  process.exit(0);
});

process.on("SIGINT", async () => {
  Logger.info("SIGINT received, shutting down gracefully");

  if (kafkaProducer) await kafkaProducer.disconnect();
  if (kafkaConsumer) await kafkaConsumer.disconnect();
  if (redisClient) await redisClient.disconnect();
  if (shardRouter) await shardRouter.disconnectAll();

  process.exit(0);
});

initializeService();
