// backend/services/email/src/server.ts
import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cors from "cors";
import { ShardRouter } from "@shared/database/shard-router";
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
import { AuditService } from "@shared/logger/audit";
import { ResendEmailProvider } from "./service/email.provider";
import { EmailService } from "./service/email.service";
import { EmailEventConsumer } from "./consumer/email.consumer";
import "@shared/types";

// load environment variables
dotenv.config();

// ==================== APP INITIALIZATION ====================
const app = express();
const PORT = process.env.EMAILPORT || 3007;

let shardRouter: ShardRouter;
let auditService: AuditService;

async function initializeService() {
  try {
    // initialize database shards
    shardRouter = new ShardRouter();
    Logger.info("Database shards initialized");

    auditService = new AuditService(shardRouter);
    configureAuditLogger(auditService);

    const emailProvider = new ResendEmailProvider(process.env.RESEND_API_KEY!);

    const emailService = new EmailService(shardRouter, emailProvider);

    const ENABLE_KAFKA = process.env.ENABLE_KAFKA === "true";
    if (ENABLE_KAFKA) {
      const emailConsumer = new EmailEventConsumer(shardRouter, emailService);

      const kafkaConnected = await emailConsumer.connect();

      if (kafkaConnected) {
        await emailConsumer.subscribeToEvents();

        Logger.info("Email Kafka consumer connected and subscribed to events");
      } else {
        Logger.warn(
          "Kafka unavailable — email service running in degraded mode",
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

    // ==================== ERROR HANDLER ====================
    app.use(errorLogger);

    // Start server
    app.listen(PORT, () => {
      Logger.info(`Email Service running on port ${PORT}`);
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

  if (shardRouter) await shardRouter.disconnectAll();

  process.exit(0);
});

initializeService();
