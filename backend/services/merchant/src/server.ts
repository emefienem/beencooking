// backend/services/merchant/src/server.ts
import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cors from "cors";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { MerchantController } from "./controller/merchant";
import {
  Logger,
  configureAuditLogger,
  errorLogger,
  requestLogger,
} from "@shared/logger/logger";
import {
  corsOptions,
  helmetConfig,
  requestTracing,
} from "@shared/middleware/security.middleware";
import { registerEventHandlers } from "./events/handler";
import { AuditService } from "@shared/logger/audit";
import KYCService from "./service/kycService";
import { DocumentService } from "./service/document.service";
import { MerchantService } from "./service/merchant.service";
import { CacheService } from "@shared/database/cache-service";
import { SupportController } from "./controller/support";
import { SupportService } from "./service/support.service";
import { KafkaProducer } from "./kafka/producer";
import { StripeConnectService } from "@shared/domain/payments/stripe-connect.service";
import { NotificationEventConsumer } from "./kafka/consumer";
import { NotificationService } from "./service/notification.service";
import { NotificationController } from "./controller/notification";

// load environment variables
dotenv.config();

// ==================== APP INITIALIZATION ====================
const app = express();
const PORT = process.env.MERCHPORT || 3004;

let redisClient: RedisClient;
let shardRouter: ShardRouter;
let kafkaProducer: KafkaProducer;
let merchantService: MerchantService;
let auditService: AuditService;
let kycService: KYCService;
let documentService: DocumentService;
let cacheService: CacheService;
let eventConsumer: NotificationEventConsumer;
let notificationService: NotificationService;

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
    cacheService = new CacheService(redisClient, shardRouter);
    merchantService = new MerchantService(
      shardRouter,
      cacheService,
      redisClient,
    );
    auditService = new AuditService(shardRouter);
    kycService = new KYCService(shardRouter);
    documentService = new DocumentService(shardRouter);
    notificationService = new NotificationService(shardRouter);
    configureAuditLogger(auditService);

    if (ENABLE_KAFKA) {
      eventConsumer = new NotificationEventConsumer(
        shardRouter,
        notificationService,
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

    // routes
    const merchantController = new MerchantController(
      redisClient,
      shardRouter,
      merchantService,
      kycService,
      auditService,
      documentService,
    );
    const supportService = new SupportService(shardRouter, kafkaProducer);
    const supportController = new SupportController(
      supportService,
      redisClient,
    );
    const notificationController = new NotificationController(
      notificationService,
    );
    app.use("/api/merchant", supportController.router);
    app.use("/api/merchant", merchantController.router);
    app.use("/api/merchant", notificationController.router);

    try {
      registerEventHandlers(merchantService);
      Logger.info("Domain event handlers registered");
    } catch (error) {
      Logger.error("Domain event handlers could not be registered", error);
    }

    // ==================== ERROR HANDLER ====================
    app.use(errorLogger);

    // Start server
    app.listen(PORT, () => {
      Logger.info(`Merchant Service running on port ${PORT}`);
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

  //   if (redisClient) await redisClient.disconnect();
  if (shardRouter) await shardRouter.disconnectAll();

  process.exit(0);
});

process.on("SIGINT", async () => {
  Logger.info("SIGINT received, shutting down gracefully");

  //   if (redisClient) await redisClient.disconnect();
  if (shardRouter) await shardRouter.disconnectAll();

  process.exit(0);
});

initializeService();
