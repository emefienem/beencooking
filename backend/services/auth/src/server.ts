// backend/services/auth/server.ts
import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cors from "cors";
import { KafkaProducer } from "./kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { AuthController } from "./controller/auth";
import { errorLogger, Logger, requestLogger } from "@shared/logger/logger";

// middleware imports
import {
  corsOptions,
  helmetConfig,
  requestIdMiddleware,
  requestTracing,
} from "@shared/middleware/security.middleware";
import { ShardRouter } from "@shared/database/shard-router";

// load environment variables
dotenv.config();

// ==================== APP INITIALIZATION ====================
const app = express();
const PORT = process.env.AUTHPORT || 3001;

// Initialize connections
let kafkaProducer: KafkaProducer;
let redisClient: RedisClient;
let shardRouter: ShardRouter;

async function initializeService() {
  try {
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

    // initialize Redis
    redisClient = new RedisClient();

    const redisAvailable = await redisClient.connect();

    if (redisAvailable) {
      Logger.info("Redis client connected");
    } else {
      Logger.warn("Redis unavailable — service starting without Redis");
    }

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

    // prevent card data from being logged
    // app.use(preventCardLogging);

    // request logging
    app.use(requestLogger);

    // Health check
    app.get("/health", (req: Request, res: Response) => {
      res.json({
        status: "ok",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      });
    });

    // Routes
    const authController = new AuthController(
      kafkaProducer,
      redisClient,
      shardRouter,
    );
    app.use("/api/auth", authController.router);

    // Error handling
    // app.use(errorHandler);
    // ==================== ERROR HANDLER ====================
    app.use(errorLogger);

    // Start server
    app.listen(PORT, () => {
      Logger.info(`Auth Service running on port ${PORT}`);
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

  if (kafkaProducer) await kafkaProducer.disconnect();
  if (redisClient) await redisClient.disconnect();

  process.exit(0);
});

initializeService();
