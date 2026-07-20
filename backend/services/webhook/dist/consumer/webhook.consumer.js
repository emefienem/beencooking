"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookEventConsumer = void 0;
// backend/services/webhook/src/consumer/webhook.consumer.ts
const kafkajs_1 = require("kafkajs");
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
const webhook_service_1 = require("../service/webhook.service");
class WebhookEventConsumer {
    constructor(shardRouter, redisClient, brokers = ["localhost:9092"]) {
        this.shardRouter = shardRouter;
        this.redisClient = redisClient;
        this.brokers = brokers;
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "webhook-service",
            brokers: this.brokers,
            retry: {
                retries: 0,
            },
        });
        this.consumer = this.kafka.consumer({
            groupId: "webhook-service-group",
            sessionTimeout: 30000,
            heartbeatInterval: 3000,
        });
        // Initialize WebhookService with shardRouter
        webhook_service_1.WebhookService.initialize(shardRouter, redisClient);
    }
    async connect() {
        try {
            await this.consumer.connect();
            this.connected = true;
            logger_1.Logger.info("Webhook Kafka consumer connected");
        }
        catch (error) {
            logger_1.Logger.warn("Kafka not available - webhook service running in degraded mode");
            // Don't throw - allow service to run without Kafka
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
            case "payment.succeeded":
                await this.handlePaymentSucceeded(data, environment);
                break;
            case "payment.failed":
                await this.handlePaymentFailed(data, environment);
                break;
            case "payment.cancelled":
                await this.handlePaymentCancelled(data, environment);
                break;
            case "payment.refund.created":
                await this.handleRefundCreated(data, environment);
                break;
            case "dispute.created":
                await this.handleDisputeCreated(data, environment);
                break;
            case "dispute.resolved":
                await this.handleDisputeResolved(data, environment);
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
        await webhook_service_1.WebhookService.sendWebhook({
            event: webhook_service_1.WebhookService.EVENTS.PAYMENT_INTENT_CREATED,
            merchantId: data.merchantId,
            transactionId: data.paymentIntentId,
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
    async handlePaymentSucceeded(data, environment) {
        logger_1.Logger.info("Processing payment succeeded webhook", {
            transactionId: data.transactionId,
            merchantId: data.merchantId,
        });
        await webhook_service_1.WebhookService.sendWebhook({
            event: webhook_service_1.WebhookService.EVENTS.PAYMENT_SUCCEEDED,
            merchantId: data.merchantId,
            transactionId: data.transactionId,
            data: {
                id: data.transactionId,
                paymentIntentId: data.paymentIntentId,
                amount: data.amount,
                currency: data.currency,
                status: "SUCCEEDED",
                paymentMethod: data.paymentMethod,
                merchantCustomerRef: data.merchantCustomerRef,
                processedAt: data.processedAt || new Date().toISOString(),
            },
        }, environment);
    }
    async handlePaymentFailed(data, environment) {
        logger_1.Logger.info("Processing payment failed webhook", {
            paymentIntentId: data.paymentIntentId,
            merchantId: data.merchantId,
            reason: data.reason,
        });
        await webhook_service_1.WebhookService.sendWebhook({
            event: webhook_service_1.WebhookService.EVENTS.PAYMENT_FAILED,
            merchantId: data.merchantId,
            transactionId: data.transactionId || data.paymentIntentId,
            data: {
                id: data.transactionId || data.paymentIntentId,
                paymentIntentId: data.paymentIntentId,
                amount: data.amount,
                currency: data.currency,
                status: "FAILED",
                failureReason: data.reason,
                failureCode: data.failureCode,
            },
        }, environment);
    }
    async handlePaymentCancelled(data, environment) {
        logger_1.Logger.info("Processing payment cancelled webhook", {
            paymentIntentId: data.paymentIntentId,
            merchantId: data.merchantId,
        });
        await webhook_service_1.WebhookService.sendWebhook({
            event: webhook_service_1.WebhookService.EVENTS.PAYMENT_CANCELLED,
            merchantId: data.merchantId,
            transactionId: data.paymentIntentId,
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
        await webhook_service_1.WebhookService.sendWebhook({
            event: webhook_service_1.WebhookService.EVENTS.REFUND_CREATED,
            merchantId: data.merchantId,
            transactionId: data.transactionId,
            data: {
                id: data.refundId,
                transactionId: data.transactionId,
                amount: data.amount,
                currency: data.currency,
                reason: data.reason,
                status: "SUCCEEDED",
            },
        }, environment);
    }
    async handleDisputeCreated(data, environment) {
        logger_1.Logger.info("Processing dispute created webhook", {
            disputeId: data.disputeId,
            merchantId: data.merchantId,
        });
        await webhook_service_1.WebhookService.sendWebhook({
            event: webhook_service_1.WebhookService.EVENTS.DISPUTED_OPEN,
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
            ? webhook_service_1.WebhookService.EVENTS.DISPUTED_WON
            : webhook_service_1.WebhookService.EVENTS.DISPUTED_LOST;
        await webhook_service_1.WebhookService.sendWebhook({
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
}
exports.WebhookEventConsumer = WebhookEventConsumer;
