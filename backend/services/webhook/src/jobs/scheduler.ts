import cron from "node-cron";
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { WebhookService } from "../service/webhook.service";

export class WebhookJobScheduler {
  private shardRouter: ShardRouter;

  constructor(
    shardRouter: ShardRouter,
    private webhookService: WebhookService,
  ) {
    this.shardRouter = shardRouter;
  }

  public start(): void {
    // Process webhook retries every minute
    cron.schedule("* * * * *", async () => {
      try {
        Logger.info("Starting webhook retry processor");

        await this.webhookService.processRetries();

        Logger.info("Completed webhook retry processor");
      } catch (error: any) {
        Logger.error("Webhook retry processor failed", {
          error: error.message,
        });
      }
    });

    Logger.info("Webhook job scheduler started");
  }

  public stop(): void {
    // Cleanup can be added here if scheduler tasks need
    // to be explicitly stopped during graceful shutdown.
    Logger.info("Webhook job scheduler stopped");
  }
}
