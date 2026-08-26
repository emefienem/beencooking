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
import {
  Logger,
  configureAuditLogger,
  errorLogger,
  requestLogger,
} from "@shared/logger/logger";
import {
  corsOptions,
  helmetConfig,
  preventCardLogging,
  requestTracing,
} from "@shared/middleware/security.middleware";
import { maintenanceMiddleware } from "@shared/middleware/maintenance.middleware";
import { PaymentJobScheduler } from "./jobs/scheduler";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
import { RiskScoringService } from "./risk/risk.service";
import { StripeWebhookController } from "./controller/stripe-webhook.controller";
import { StripeService } from "@shared/domain/payments/stripe.service";
import { PaymentService } from "./service/payment.service";
import { RefundService } from "./service/refund.service";
import { DisputeService } from "@shared/domain/payments/dispute.service";
import { AuditService } from "@shared/logger/audit";
import { SubscriptionPlanService } from "./service/subscription-plan.service";
import { CustomerSubscriptionService } from "./service/customer-subscription.service";
import { SubscriptionEventConsumer } from "./kafka/subscription.consumer";

import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
import { PayoutService } from "./service/payout.service";
import { StripeConnectService } from "@shared/domain/payments/stripe-connect.service";
import { ProductService } from "./service/product.service";
import { ProductController } from "./controller/product";
import { OutboxWorker } from "./jobs/outbox.worker";
// load environment variables
dotenv.config();

// ==================== APP INITIALIZATION ====================
const app = express();
const PORT = process.env.PAYPORT || 3002;

let kafkaProducer: KafkaProducer;
let kafkaConsumer: KafkaConsumer;
let subscriptionConsumer: SubscriptionEventConsumer;
let redisClient: RedisClient;
let shardRouter: ShardRouter;

async function initializeService() {
  try {
    shardRouter = new ShardRouter();
    Logger.info("Database shards initialized");

    // ==================== REDIS ====================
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

    // ==================== STRIPE ====================
    const stripeService = new StripeService(process.env.STRIPE_SECRET_KEY!);

    // ==================== DOMAIN SERVICES ====================
    const eventService = new PaymentEventService(shardRouter);

    const productService = new ProductService(shardRouter, redisClient);

    const paymentService = new PaymentService(
      shardRouter,
      redisClient,
      kafkaProducer,
      stripeService,
      eventService,
      productService,
    );

    const refundService = new RefundService(
      shardRouter,
      redisClient,
      kafkaProducer,
      stripeService,
      eventService,
    );

    const disputeService = new DisputeService(
      shardRouter,
      redisClient,
      eventService,
    );

    const customerSubscriptionService = new CustomerSubscriptionService(
      shardRouter,
      redisClient,
      paymentService,
    );

    const subscriptionPlanService = new SubscriptionPlanService(
      shardRouter,
      redisClient,
      productService,
    );

    const payoutService = new PayoutService(
      shardRouter,
      redisClient,
      kafkaProducer,
      stripeService,
      eventService,
    );

    const stripeConnectService = new StripeConnectService(
      stripeService,
      shardRouter,
      process.env.APP_URL!,
    );

    // ==================== KAFKA CONSUMERS ====================
    if (ENABLE_KAFKA) {
      kafkaConsumer = new KafkaConsumer(shardRouter, redisClient);

      subscriptionConsumer = new SubscriptionEventConsumer(
        customerSubscriptionService,
      );

      const kafkaConnected = await kafkaConsumer.connect();

      if (kafkaConnected) {
        Logger.info("Kafka consumer connected");
      } else {
        Logger.warn("Kafka consumer unavailable — running in degraded mode");
      }
    }

    // ==================== CONTROLLERS ====================
    const paymentController = new PaymentController(
      kafkaProducer,
      redisClient,
      shardRouter,
      paymentService,
      refundService,
      disputeService,
      subscriptionPlanService,
      customerSubscriptionService,
      stripeService,
      payoutService,
      stripeConnectService,
    );
    const stripeWebhookController = new StripeWebhookController(
      stripeService,
      paymentService,
      refundService,
      disputeService,
      process.env.STRIPE_WEBHOOK_SECRET!,
      payoutService,
      stripeConnectService,
    );

    const productController = new ProductController(productService);

    const auditService = new AuditService(shardRouter);

    configureAuditLogger(auditService);
    // ==================== SECURITY MIDDLEWARE (FIRST!) ====================
    // helmet - Security headers
    app.use(helmetConfig);
    app.use(cors(corsOptions));

    app.use(requestTracing);

    app.use(
      "/api/stripe/webhook",
      express.raw({ type: "application/json" }),
      stripeWebhookController.router,
    );

    // body parsing with size limits (prevent DOS)
    app.use(express.json({ limit: "10kb" }));
    app.use(express.urlencoded({ extended: true, limit: "10kb" }));

    app.use(maintenanceMiddleware);
    app.use(distributedLock(redisClient));

    app.use(preventCardLogging);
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
    RiskScoringService.initialize(shardRouter, redisClient);

    // routes
    app.use("/api/payments", paymentController.router);
    app.use("/api/payments", productController.router);
    // ==================== ERROR HANDLER ====================
    app.use(errorLogger);

    // Start server
    app.listen(PORT, () => {
      Logger.info(`Payment Service running on port ${PORT}`);
      Logger.info(`📝 Environment: ${process.env.NODE_ENV || "development"}`);
      Logger.info(`🔒 Security: CORS, Helmet enabled`);
    });
    const jobScheduler = new PaymentJobScheduler(
      shardRouter,
      customerSubscriptionService,
      payoutService,
    );
    jobScheduler.start();
    if (ENABLE_KAFKA && kafkaProducer) {
      const outboxWorker = new OutboxWorker(shardRouter, kafkaProducer);
      outboxWorker.start();
    }
  } catch (error: any) {
    Logger.error(error);
    process.exit(1);
  }

  setInterval(() => {
    SystemFlagGuard.refresh();
  }, 60000);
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
