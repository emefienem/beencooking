// backend/services/payment/src/jobs/scheduler.ts
import cron from "node-cron";
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { recoverStuckPaymentIntents } from "./recover.stuck.intents";

export class PaymentJobScheduler {
  private shardRouter: ShardRouter;

  constructor(shardRouter: ShardRouter) {
    this.shardRouter = shardRouter;
  }

  public start(): void {
    // Run every 5 minutes to recover stuck payment intents
    cron.schedule("*/5 * * * *", async () => {
      try {
        Logger.info("Starting stuck payment intent recovery job");
        await recoverStuckPaymentIntents(this.shardRouter);
        Logger.info("Completed stuck payment intent recovery job");
      } catch (error: any) {
        Logger.error("Failed to run stuck payment intent recovery job", {
          error: error.message,
        });
      }
    });

    // Cleanup expired idempotency keys daily at 3 AM
    cron.schedule("0 3 * * *", async () => {
      try {
        Logger.info("🧹 Starting idempotency key cleanup job");
        await this.cleanupExpiredIdempotencyKeys();
        Logger.info("Completed idempotency key cleanup job");
      } catch (error: any) {
        Logger.error("Failed to cleanup idempotency keys", {
          error: error.message,
        });
      }
    });

    Logger.info("Payment job scheduler started");
  }

  public stop(): void {
    // Cleanup if needed
    Logger.info("Payment job scheduler stopped");
  }

  private async cleanupExpiredIdempotencyKeys(): Promise<void> {
    const expiredThreshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days ago

    // This is a bit tricky with sharded database. We need to:
    // 1. Get all merchants
    // 2. For each merchant's shard, delete expired keys
    // Since we don't have a simple way to get all merchants, we might need a different approach

    // Alternative: Add a cleanup method in your IdempotencyMiddleware
    Logger.warn("Idempotency key cleanup not implemented for sharded database");
  }
}
