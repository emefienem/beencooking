"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentJobScheduler = void 0;
// backend/services/payment/src/jobs/scheduler.ts
const node_cron_1 = __importDefault(require("node-cron"));
const logger_1 = require("@shared/logger/logger");
const recover_stuck_intents_1 = require("./recover.stuck.intents");
class PaymentJobScheduler {
    constructor(shardRouter, refundService, customerSubscriptionService, payoutService) {
        this.refundService = refundService;
        this.customerSubscriptionService = customerSubscriptionService;
        this.payoutService = payoutService;
        this.shardRouter = shardRouter;
    }
    start() {
        // run every 5 minutes to recover stuck payment intents
        node_cron_1.default.schedule("*/5 * * * *", async () => {
            try {
                logger_1.Logger.info("Starting stuck payment intent recovery job");
                await (0, recover_stuck_intents_1.recoverStuckPaymentIntents)(this.shardRouter);
                logger_1.Logger.info("Completed stuck payment intent recovery job");
            }
            catch (error) {
                logger_1.Logger.error("Failed to run stuck payment intent recovery job", {
                    error: error.message,
                });
            }
        });
        node_cron_1.default.schedule("*/15 * * * *", async () => {
            try {
                logger_1.Logger.info("Running refund reconciliation processor");
                await this.refundService.reconcileStuckRefunds();
            }
            catch (error) {
                logger_1.Logger.error("Refund reconciliation job failed", {
                    error: error.message,
                });
            }
        });
        // process due subscriptions every hour
        node_cron_1.default.schedule("0 * * * *", async () => {
            try {
                logger_1.Logger.info("Running subscription processor");
                await this.customerSubscriptionService.processDueSubscriptions();
            }
            catch (error) {
                logger_1.Logger.error("Subscription processor failed", {
                    error: error.message,
                });
            }
        });
        // retry failed payments every 6 hour
        node_cron_1.default.schedule("0 */6 * * *", async () => {
            try {
                logger_1.Logger.info("Running failed-payment retry processor");
                await this.customerSubscriptionService.retryFailedPayments();
            }
            catch (error) {
                logger_1.Logger.error("Retring failed payment processor failed", {
                    error: error.message,
                });
            }
        });
        node_cron_1.default.schedule("*/5 * * * *", async () => {
            try {
                logger_1.Logger.info("Running payout reconciliation");
                await this.payoutService.reconcileStuckPayouts();
            }
            catch (error) {
                logger_1.Logger.error("Payout reconciliation failed", {
                    error: error.message,
                });
            }
        });
        node_cron_1.default.schedule("*/5 * * * *", async () => {
            try {
                logger_1.Logger.info("Running transferred payout retry processor");
                await this.payoutService.retryTransferredPayouts();
            }
            catch (error) {
                logger_1.Logger.error("Transferred payout retry processor failed", {
                    error: error.message,
                });
            }
        });
        logger_1.Logger.info("Payment job scheduler started");
    }
    stop() {
        // Cleanup if needed
        logger_1.Logger.info("Payment job scheduler stopped");
    }
}
exports.PaymentJobScheduler = PaymentJobScheduler;
