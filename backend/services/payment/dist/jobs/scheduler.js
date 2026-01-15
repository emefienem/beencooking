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
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
    }
    start() {
        // Run every 5 minutes to recover stuck payment intents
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
        // Cleanup expired idempotency keys daily at 3 AM
        node_cron_1.default.schedule("0 3 * * *", async () => {
            try {
                logger_1.Logger.info("🧹 Starting idempotency key cleanup job");
                await this.cleanupExpiredIdempotencyKeys();
                logger_1.Logger.info("Completed idempotency key cleanup job");
            }
            catch (error) {
                logger_1.Logger.error("Failed to cleanup idempotency keys", {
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
    async cleanupExpiredIdempotencyKeys() {
        const expiredThreshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days ago
        // This is a bit tricky with sharded database. We need to:
        // 1. Get all merchants
        // 2. For each merchant's shard, delete expired keys
        // Since we don't have a simple way to get all merchants, we might need a different approach
        // Alternative: Add a cleanup method in your IdempotencyMiddleware
        logger_1.Logger.warn("Idempotency key cleanup not implemented for sharded database");
    }
}
exports.PaymentJobScheduler = PaymentJobScheduler;
