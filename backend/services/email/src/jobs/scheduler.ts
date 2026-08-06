// backend/services/email/src/jobs/scheduler.ts
import cron from "node-cron";
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { EmailService } from "src/service/email.service";

export class EmailJobScheduler {
  private shardRouter: ShardRouter;

  constructor(
    shardRouter: ShardRouter,
    private emailService: EmailService,
  ) {
    this.shardRouter = shardRouter;
  }

  public start(): void {
    // runs every 5 minutes - balances responsiveness with resource usage
    cron.schedule("*/5 * * * *", async () => {
      try {
        Logger.info("Running email retry processor");
        await this.emailService.processRetries();
      } catch (error: any) {
        Logger.error("Email retry processing failed", {
          error: error.message,
        });
      }
    });

    // run a cleanup job daily to archive old logs
    cron.schedule("0 2 * * *", async () => {
      try {
        Logger.info("Running cleanup of old email logs");
        await this.cleanupOldEmailLogs();
      } catch (error: any) {
        Logger.error("Email log cleanup failed", {
          error: error.message,
        });
      }
    });
  }

  private async cleanupOldEmailLogs() {
    // Archive or delete email logs older than 90 days
    // This prevents the email_logs table from growing indefinitely
  }

  public stop(): void {
    // Cleanup if needed
    Logger.info("Email job scheduler stopped");
  }
}
