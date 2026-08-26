"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationEventConsumer = void 0;
// backend/services/merchant/src/kafka/consumer.ts
const kafkajs_1 = require("kafkajs");
const logger_1 = require("@shared/logger/logger");
const kafka_config_1 = require("@shared/kafka/kafka.config");
const prisma_1 = require("@shared/generated/prisma");
class NotificationEventConsumer {
    constructor(shardRouter, notificationService) {
        this.shardRouter = shardRouter;
        this.notificationService = notificationService;
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "notification-service",
            ...(0, kafka_config_1.getKafkaConfig)(),
            retry: { retries: 0 },
        });
        const environment = process.env.NODE_ENV === "production" ? "production" : "development";
        this.consumer = this.kafka.consumer({
            groupId: `notification-service-${environment}`,
            sessionTimeout: 30000,
            heartbeatInterval: 3000,
        });
    }
    async connect() {
        try {
            await this.consumer.connect();
            this.connected = true;
            logger_1.Logger.info("Notification Kafka consumer connected");
            return true;
        }
        catch (error) {
            this.connected = false;
            logger_1.Logger.warn("Kafka not available - notification service running in degraded mode", { error });
            return false;
        }
    }
    async disconnect() {
        if (this.connected) {
            await this.consumer.disconnect();
            this.connected = false;
        }
    }
    async subscribeToEvents() {
        if (!this.connected) {
            logger_1.Logger.warn("Kafka not connected - cannot subscribe to events");
            return;
        }
        const topics = [
            "payments.events",
            "refunds.events",
            "disputes.events",
            "merchant.events",
        ];
        for (const topic of topics) {
            await this.consumer.subscribe({ topic, fromBeginning: false });
            logger_1.Logger.info("Notification consumer subscribed to Kafka topic", { topic });
        }
        this.consumer
            .run({ eachMessage: this.handleMessage.bind(this) })
            .catch((error) => {
            logger_1.Logger.error("Notification Kafka consumer crashed", {
                error: error.message,
                stack: error.stack,
            });
        });
    }
    async handleMessage(payload) {
        const { topic, partition, message } = payload;
        try {
            const raw = message.value?.toString();
            if (!raw)
                throw new Error("Kafka message has no value");
            const event = JSON.parse(raw);
            logger_1.Logger.info("Notification consumer received event", {
                topic,
                partition,
                offset: message.offset,
                eventType: event.type,
                eventId: event.id,
            });
            await this.routeEvent(event);
        }
        catch (error) {
            logger_1.Logger.error("Error processing event for notification", {
                error: error.message,
                stack: error.stack,
                topic,
                partition,
                offset: message.offset,
            });
        }
    }
    async routeEvent(event) {
        const { type, data } = event;
        switch (type) {
            case "payment.succeeded":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.PAYMENT_SUCCEEDED,
                    title: "Payment received",
                    body: `A payment of ${data.amount} ${data.currency ?? ""} succeeded.`,
                    metadata: {
                        transactionId: data.transactionId,
                        paymentIntentId: data.paymentIntentId,
                    },
                });
                break;
            case "payment.failed":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.PAYMENT_FAILED,
                    title: "Payment failed",
                    body: data.reason || "A payment attempt failed.",
                    metadata: {
                        transactionId: data.transactionId,
                        paymentIntentId: data.paymentIntentId,
                    },
                });
                break;
            case "payment.refund.created":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.REFUND_CREATED,
                    title: "Refund issued",
                    body: `A refund of ${data.amount} ${data.currency ?? ""} was issued.`,
                    metadata: {
                        refundId: data.refundId,
                        transactionId: data.transactionId,
                    },
                });
                break;
            case "dispute.created":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.DISPUTE_OPENED,
                    title: "New dispute opened",
                    body: `A customer disputed a charge of ${data.amount} ${data.currency ?? ""}.`,
                    metadata: {
                        disputeId: data.disputeId,
                        transactionId: data.transactionId,
                    },
                });
                break;
            case "dispute.response.submitted":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.DISPUTE_RESPONSE_SUBMITTED,
                    title: "Dispute response submitted",
                    body: `Dispute response ${data.disputeId} was submitted`,
                    metadata: { disputeId: data.disputeId },
                });
                break;
            case "dispute.resolved":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.DISPUTE_RESOLVED,
                    title: data.outcome === "MERCHANT_WON" ? "Dispute won" : "Dispute lost",
                    body: `Dispute ${data.disputeId} was resolved: ${data.outcome}.`,
                    metadata: { disputeId: data.disputeId },
                });
                break;
            case "payout.succeeded":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.PAYOUT_SUCCEEDED,
                    title: "Payout completed",
                    body: `${data.amount} ${data.currency ?? ""} was sent to your bank account.`,
                    metadata: { payoutId: data.payoutId },
                });
                break;
            case "payout.failed":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.PAYOUT_FAILED,
                    title: "Payout failed",
                    body: "A payout to your bank account could not be completed.",
                    metadata: { payoutId: data.payoutId },
                });
                break;
            // NEW — these three only exist because of the WebhookConfigService
            // edit below, which publishes them for the first time.
            case "merchant.webhook.configured":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.WEBHOOK_CONFIGURED,
                    title: "Webhook endpoint configured",
                    body: `A webhook endpoint was set for ${data.environment}. Verify it to start receiving events.`,
                    metadata: { url: data.url },
                });
                break;
            case "merchant.webhook.verified":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.WEBHOOK_VERIFIED,
                    title: "Webhook verified",
                    body: `Your ${data.environment} webhook endpoint was successfully verified.`,
                    metadata: { url: data.url },
                });
                break;
            case "merchant.webhook.secret_rotated":
                await this.notify(data.merchantId, data.environment, {
                    type: prisma_1.NotificationType.WEBHOOK_SECRET_ROTATED,
                    title: "Webhook secret rotated",
                    body: `Your ${data.environment} webhook signing secret was rotated. The old secret stays valid for 24 hours.`,
                    metadata: {},
                });
                break;
            default:
                // Not every event needs a bell-icon notification (payment.intent.created
                // is high-frequency and low-signal, for example) — silently skip.
                break;
        }
    }
    async notify(merchantId, environment, input) {
        if (!merchantId) {
            logger_1.Logger.warn("Notification event missing merchantId, skipping", {
                type: input.type,
            });
            return;
        }
        const merchant = await this.shardRouter.executeGlobal((db) => db.merchant.findUnique({
            where: { id: merchantId },
            select: { userId: true },
        }));
        if (!merchant) {
            logger_1.Logger.warn("Notification consumer: merchant not found", { merchantId });
            return;
        }
        try {
            await this.notificationService.create({
                merchantId,
                merchantUserId: merchant.userId,
                type: input.type,
                title: input.title,
                body: input.body,
                environment: environment === "LIVE"
                    ? prisma_1.Environment.LIVE
                    : environment === "TEST"
                        ? prisma_1.Environment.TEST
                        : undefined,
                metadata: input.metadata,
            });
        }
        catch (err) {
            logger_1.Logger.error("Failed to persist notification", {
                error: err.message,
                merchantId,
                type: input.type,
            });
        }
    }
}
exports.NotificationEventConsumer = NotificationEventConsumer;
