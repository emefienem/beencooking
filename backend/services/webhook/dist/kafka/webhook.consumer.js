"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookEventConsumer = void 0;
// backend/services/webhook/src/kafka/webhook.consumer.ts
const kafkajs_1 = require("kafkajs");
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
const kafka_config_1 = require("@shared/kafka/kafka.config");
class WebhookEventConsumer {
    constructor(shardRouter, redisClient, webhookService) {
        this.shardRouter = shardRouter;
        this.redisClient = redisClient;
        this.webhookService = webhookService;
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "webhook-service",
            ...(0, kafka_config_1.getKafkaConfig)(),
            retry: {
                retries: 0,
            },
        });
        const environment = process.env.NODE_ENV === "production" ? "production" : "development";
        this.consumer = this.kafka.consumer({
            groupId: `webhook-service-${environment}`,
            sessionTimeout: 30000,
            heartbeatInterval: 3000,
        });
    }
    async connect() {
        try {
            await this.consumer.connect();
            this.connected = true;
            logger_1.Logger.info("Webhook Kafka consumer connected");
            return true;
        }
        catch (error) {
            this.connected = false;
            logger_1.Logger.warn("Kafka not available - webhook service running in degraded mode", { error });
            return false;
        }
    }
    async disconnect() {
        if (this.connected) {
            await this.consumer.disconnect();
            this.connected = false;
            logger_1.Logger.info("Webhook Kafka consumer disconnected");
        }
    }
    async subscribeToEvents() {
        if (!this.connected) {
            logger_1.Logger.warn("Kafka not connected - cannot subscribe to events");
            return;
        }
        const topics = ["payments.events", "refunds.events", "disputes.events"];
        for (const topic of topics) {
            await this.consumer.subscribe({
                topic,
                fromBeginning: false,
            });
            logger_1.Logger.info(`Subscribed to topic: ${topic}`);
        }
        await this.consumer.run({
            eachMessage: this.handleMessage.bind(this),
        });
    }
    async handleMessage(payload) {
        const { topic, partition, message } = payload;
        try {
            const event = JSON.parse(message.value?.toString() || "{}");
            logger_1.Logger.info("Received webhook event", {
                topic,
                partition,
                eventType: event.type,
                eventId: event.id,
                offset: message.offset,
            });
            // Route to appropriate webhook handler
            await this.routeEvent(event);
        }
        catch (error) {
            logger_1.Logger.error("Error processing webhook event", {
                error,
                topic,
                partition,
                offset: message.offset,
            });
            // Don't throw - would stop consumer
        }
    }
    async routeEvent(event) {
        const { type, data } = event;
        // Determine environment from event data
        const environment = this.getEnvironment(event);
        switch (type) {
            case "payment.intent.created":
                await this.handlePaymentIntentCreated(data, environment);
                break;
            case "payment.intent.finalized":
                await this.handlePaymentIntentFinalized(data, environment);
                break;
            case "payment.succeeded":
                await this.handlePaymentSucceeded(data, environment);
                break;
            case "payment.failed":
                await this.handlePaymentFailed(data, environment);
                break;
            case "payment.cancelled":
                await this.handlePaymentCancelled(data, environment);
                break;
            case "payment.refund":
                await this.handleRefundCreated(data, environment);
                break;
            case "dispute.created":
                await this.handleDisputeCreated(data, environment);
                break;
            case "dispute.resolved":
                await this.handleDisputeResolved(data, environment);
                break;
            case "payout.succeeded":
                await this.handlePayoutSucceeded(data, environment);
                break;
            case "payout.failed":
                await this.handlePayoutFailed(data, environment);
                break;
            default:
                logger_1.Logger.warn("Unknown event type", { type, eventId: event.id });
        }
    }
    getEnvironment(event) {
        // Extract environment from event data or default to TEST
        const env = event.data?.environment || event.data?.env || "TEST";
        return env === "LIVE" ? prisma_1.Environment.LIVE : prisma_1.Environment.TEST;
    }
    // ==================== EVENT HANDLERS ====================
    async handlePaymentIntentCreated(data, environment) {
        logger_1.Logger.info("Processing payment intent created webhook", {
            paymentIntentId: data.paymentIntentId,
            merchantId: data.merchantId,
        });
        await this.webhookService.sendWebhook({
            event: this.webhookService.EVENTS.PAYMENT_INTENT_CREATED,
            merchantId: data.merchantId,
            // transactionId: data.paymentIntentId,
            data: {
                id: data.paymentIntentId,
                amount: data.amount,
                currency: data.currency,
                environment: environment,
                riskScore: data.riskScore,
                riskLevel: data.riskLevel,
                merchantCustomerRef: data.merchantCustomerRef,
                country: data.country,
            },
        }, environment);
    }
    async handlePaymentIntentFinalized(data, environment) {
        logger_1.Logger.info("Processing payment intent finalized webhook", {
            paymentIntentId: data.paymentIntentId,
            merchantId: data.merchantId,
        });
        await this.webhookService.sendWebhook({
            event: this.webhookService.EVENTS.PAYMENT_INTENT_FINALIZED,
            merchantId: data.merchantId,
            // transactionId: data.paymentIntentId,
            data: {
                id: data.paymentIntentId,
                merchantUserId: data.merchantUserId,
                amount: data.subscriptionId,
                currency: data.currency,
                environment: environment,
                outcome: data.outcome,
            },
        }, environment);
    }
    async handlePaymentSucceeded(data, environment) {
        logger_1.Logger.info("Processing payment succeeded webhook", {
            transactionId: data.transactionId,
            merchantId: data.merchantId,
        });
        await this.webhookService.sendPaymentSucceeded(data.transactionId, environment);
    }
    async handlePaymentFailed(data, environment) {
        logger_1.Logger.info("Processing payment failed webhook", {
            paymentIntentId: data.paymentIntentId,
            merchantId: data.merchantId,
            reason: data.reason,
        });
        await this.webhookService.sendPaymentFailed(data.transactionId || data.paymentIntentId, environment);
    }
    async handlePaymentCancelled(data, environment) {
        logger_1.Logger.info("Processing payment cancelled webhook", {
            paymentIntentId: data.paymentIntentId,
            merchantId: data.merchantId,
        });
        await this.webhookService.sendWebhook({
            event: this.webhookService.EVENTS.PAYMENT_CANCELLED,
            merchantId: data.merchantId,
            // transactionId: data.paymentIntentId,
            data: {
                id: data.paymentIntentId,
                amount: data.amount,
                currency: data.currency,
            },
        }, environment);
    }
    async handleRefundCreated(data, environment) {
        logger_1.Logger.info("Processing refund created webhook", {
            refundId: data.refundId,
            merchantId: data.merchantId,
        });
        await this.webhookService.sendRefundCreated(data.refundId, environment);
    }
    async handleDisputeCreated(data, environment) {
        logger_1.Logger.info("Processing dispute created webhook", {
            disputeId: data.disputeId,
            merchantId: data.merchantId,
        });
        await this.webhookService.sendWebhook({
            event: this.webhookService.EVENTS.DISPUTED_OPEN,
            merchantId: data.merchantId,
            transactionId: data.transactionId,
            data: {
                id: data.disputeId,
                transactionId: data.transactionId,
                amount: data.amount,
                currency: data.currency,
                reason: data.reason,
                status: "OPEN",
            },
        }, environment);
    }
    async handleDisputeResolved(data, environment) {
        logger_1.Logger.info("Processing dispute resolved webhook", {
            disputeId: data.disputeId,
            merchantId: data.merchantId,
            outcome: data.outcome,
        });
        const event = data.outcome === "WON"
            ? this.webhookService.EVENTS.DISPUTED_WON
            : this.webhookService.EVENTS.DISPUTED_LOST;
        await this.webhookService.sendWebhook({
            event,
            merchantId: data.merchantId,
            transactionId: data.transactionId,
            data: {
                id: data.disputeId,
                transactionId: data.transactionId,
                outcome: data.outcome,
                resolvedAt: new Date().toISOString(),
            },
        }, environment);
    }
    async handlePayoutSucceeded(data, environment) {
        logger_1.Logger.info("Processing payout succeeded webhook", {
            payoutId: data.payoutId,
            merchantId: data.merchantId,
        });
        await this.webhookService.sendWebhook({
            event: this.webhookService.EVENTS.PAYOUT_SUCCEEDED,
            merchantId: data.merchantId,
            data: {
                id: data.payoutId,
                payoutId: data.payoutId,
                amount: data.amount,
                currency: data.currency,
                environment,
                status: "SUCCEEDED",
            },
        }, environment);
    }
    async handlePayoutFailed(data, environment) {
        logger_1.Logger.info("Processing payout failed webhook", {
            payoutId: data.payoutId,
            merchantId: data.merchantId,
        });
        await this.webhookService.sendWebhook({
            event: this.webhookService.EVENTS.PAYOUT_FAILED,
            merchantId: data.merchantId,
            data: {
                id: data.payoutId,
                payoutId: data.payoutId,
                amount: data.amount,
                currency: data.currency,
                environment,
                status: "FAILED",
            },
        }, environment);
    }
}
exports.WebhookEventConsumer = WebhookEventConsumer;
