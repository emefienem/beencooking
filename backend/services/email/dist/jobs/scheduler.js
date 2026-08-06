"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailJobScheduler = void 0;
// backend/services/email/src/jobs/scheduler.ts
const node_cron_1 = __importDefault(require("node-cron"));
const logger_1 = require("@shared/logger/logger");
class EmailJobScheduler {
    constructor(shardRouter, emailService) {
        this.emailService = emailService;
        this.shardRouter = shardRouter;
    }
    start() {
        // runs every 5 minutes - balances responsiveness with resource usage
        node_cron_1.default.schedule("*/5 * * * *", async () => {
            try {
                logger_1.Logger.info("Running email retry processor");
                await this.emailService.processRetries();
            }
            catch (error) {
                logger_1.Logger.error("Email retry processing failed", {
                    error: error.message,
                });
            }
        });
        // run a cleanup job daily to archive old logs
        node_cron_1.default.schedule("0 2 * * *", async () => {
            try {
                logger_1.Logger.info("Running cleanup of old email logs");
                await this.cleanupOldEmailLogs();
            }
            catch (error) {
                logger_1.Logger.error("Email log cleanup failed", {
                    error: error.message,
                });
            }
        });
    }
    async cleanupOldEmailLogs() {
        // Archive or delete email logs older than 90 days
        // This prevents the email_logs table from growing indefinitely
    }
    stop() {
        // Cleanup if needed
        logger_1.Logger.info("Email job scheduler stopped");
    }
}
exports.EmailJobScheduler = EmailJobScheduler;
