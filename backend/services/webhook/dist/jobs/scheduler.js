"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookJobScheduler = void 0;
const node_cron_1 = __importDefault(require("node-cron"));
const logger_1 = require("@shared/logger/logger");
class WebhookJobScheduler {
    constructor(shardRouter, webhookService) {
        this.webhookService = webhookService;
        this.shardRouter = shardRouter;
    }
    start() {
        // Process webhook retries every minute
        node_cron_1.default.schedule("* * * * *", async () => {
            try {
                logger_1.Logger.info("Starting webhook retry processor");
                await this.webhookService.processRetries();
                logger_1.Logger.info("Completed webhook retry processor");
            }
            catch (error) {
                logger_1.Logger.error("Webhook retry processor failed", {
                    error: error.message,
                });
            }
        });
        logger_1.Logger.info("Webhook job scheduler started");
    }
    stop() {
        // Cleanup can be added here if scheduler tasks need
        // to be explicitly stopped during graceful shutdown.
        logger_1.Logger.info("Webhook job scheduler stopped");
    }
}
exports.WebhookJobScheduler = WebhookJobScheduler;
