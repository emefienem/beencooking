// backend/services/admin/src/server.ts
import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cors from "cors";
import { RedisClient } from "@shared/database/redis";
import {
  configureAuditLogger,
  errorLogger,
  Logger,
  requestLogger,
} from "@shared/logger/logger";
import {
  corsOptions,
  helmetConfig,
  requestTracing,
} from "@shared/middleware/security.middleware";
import { ShardRouter } from "@shared/database/shard-router";
import { AdminController } from "./controller.ts/admin";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
import { AuditService } from "@shared/logger/audit";
import { AdminService } from "./service/admin";
import { DisputeService } from "@shared/domain/payments/dispute.service";
import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
import { PaymentProviderRegistry } from "@shared/domain/payments/providers/payment-provider.registry";
import { AdminAuthService } from "./service/admin.auth.service";
import "@shared/types";

// load environment variables
dotenv.config();

// ==================== APP INITIALIZATION ====================
const app = express();
const PORT = process.env.ADMINPORT || 3006;

// Initialize connections
let redisClient: RedisClient;
let shardRouter: ShardRouter;

async function initializeService() {
  try {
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

    SystemFlagGuard.initialize();

    const auditService = new AuditService(shardRouter);

    configureAuditLogger(auditService);

    const eventService = new PaymentEventService(shardRouter);
    const disputeService = new DisputeService(
      shardRouter,
      redisClient,
      eventService,
    );
    const providerRegistry = new PaymentProviderRegistry();
    const adminService = new AdminService(
      shardRouter,
      redisClient,
      disputeService,
      providerRegistry,
    );
    const adminAuthService = new AdminAuthService(redisClient);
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

    // Health check
    app.get("/health", (req: Request, res: Response) => {
      res.json({
        status: "ok",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      });
    });

    // Routes
    const adminController = new AdminController(
      shardRouter,
      redisClient,
      adminService,
      disputeService,
      eventService,
      adminAuthService,
      providerRegistry,
    );
    app.use("/api/admin", adminController.router);

    // ==================== ERROR HANDLER ====================
    app.use(errorLogger);

    // Start server
    app.listen(PORT, () => {
      Logger.info(`Admin Service running on port ${PORT}`);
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

  if (redisClient) await redisClient.disconnect();

  process.exit(0);
});

initializeService();
