// backend/services/payment/src/jobs/scheduler.ts
import cron from "node-cron";
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { recoverStuckPaymentIntents } from "./recover.stuck.intents";
import { CustomerSubscriptionService } from "src/service/customer-subscription.service";
import { PayoutService } from "src/service/payout.service";
import { RefundService } from "src/service/refund.service";

export class PaymentJobScheduler {
  private shardRouter: ShardRouter;

  constructor(
    shardRouter: ShardRouter,
    private refundService: RefundService,
    private customerSubscriptionService: CustomerSubscriptionService,
    private payoutService: PayoutService,
  ) {
    this.shardRouter = shardRouter;
  }

  public start(): void {
    // run every 5 minutes to recover stuck payment intents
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

    cron.schedule("*/15 * * * *", async () => {
      try {
        Logger.info("Running refund reconciliation processor");

        await this.refundService.reconcileStuckRefunds();
      } catch (error: any) {
        Logger.error("Refund reconciliation job failed", {
          error: error.message,
        });
      }
    });

    // process due subscriptions every hour
    cron.schedule("0 * * * *", async () => {
      try {
        Logger.info("Running subscription processor");
        await this.customerSubscriptionService.processDueSubscriptions();
      } catch (error: any) {
        Logger.error("Subscription processor failed", {
          error: error.message,
        });
      }
    });

    // retry failed payments every 6 hour
    cron.schedule("0 */6 * * *", async () => {
      try {
        Logger.info("Running failed-payment retry processor");
        await this.customerSubscriptionService.retryFailedPayments();
      } catch (error: any) {
        Logger.error("Retring failed payment processor failed", {
          error: error.message,
        });
      }
    });

    cron.schedule("*/5 * * * *", async () => {
      try {
        Logger.info("Running payout reconciliation");
        await this.payoutService.reconcileStuckPayouts();
      } catch (error: any) {
        Logger.error("Payout reconciliation failed", {
          error: error.message,
        });
      }
    });

    cron.schedule("*/5 * * * *", async () => {
      try {
        Logger.info("Running transferred payout retry processor");

        await this.payoutService.retryTransferredPayouts();
      } catch (error: any) {
        Logger.error("Transferred payout retry processor failed", {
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
}
