"use strict";
// services/payment/src/kafka/subscription.consumer.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionEventConsumer = void 0;
const kafkajs_1 = require("kafkajs");
const logger_1 = require("@shared/logger/logger");
const kafka_config_1 = require("@shared/kafka/kafka.config");
class SubscriptionEventConsumer {
    constructor(subscriptionService, brokers = ["localhost:9092"]) {
        this.subscriptionService = subscriptionService;
        this.brokers = brokers;
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "subscription-service",
            ...(0, kafka_config_1.getKafkaConfig)(),
        });
        const environment = process.env.NODE_ENV === "production" ? "production" : "development";
        this.consumer = this.kafka.consumer({
            groupId: `subscription-service-${environment}`,
            sessionTimeout: 30000,
            heartbeatInterval: 3000,
        });
    }
    async connect() {
        try {
            await this.consumer.connect();
            this.connected = true;
            await this.consumer.subscribe({
                topic: "payments.events",
                fromBeginning: false,
            });
            await this.consumer.run({
                eachMessage: this.handleMessage.bind(this),
            });
            logger_1.Logger.info("Subscription Kafka consumer started");
        }
        catch (error) {
            logger_1.Logger.error("Failed to start subscription Kafka consumer", {
                error,
            });
        }
    }
    async disconnect() {
        if (this.connected) {
            await this.consumer.disconnect();
            this.connected = false;
        }
    }
    async handleMessage(payload) {
        const { message, topic, partition } = payload;
        try {
            if (!message.value)
                return;
            const event = JSON.parse(message.value.toString());
            logger_1.Logger.info("Subscription service received event", {
                topic,
                partition,
                eventId: event.id,
                eventType: event.type,
            });
            if (event.type !== "payment.intent.finalized") {
                return;
            }
            await this.handlePaymentIntentFinalized(event.data);
        }
        catch (error) {
            logger_1.Logger.error("Failed to process subscription event", {
                error: error.message,
                topic,
                partition,
                offset: message.offset,
            });
            throw error;
        }
    }
    async handlePaymentIntentFinalized(data) {
        await this.subscriptionService.handlePaymentIntentFinalized({
            paymentIntentId: data.paymentIntentId,
            subscriptionId: data.subscriptionId,
            merchantId: data.merchantId,
            merchantUserId: data.merchantUserId,
            succeeded: data.succeeded,
        });
    }
}
exports.SubscriptionEventConsumer = SubscriptionEventConsumer;
