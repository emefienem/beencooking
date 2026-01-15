"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.KafkaProducer = void 0;
// backend/services/payment/src/kafka/producer.ts
const crypto_1 = __importDefault(require("crypto"));
const kafkajs_1 = require("kafkajs");
const logger_1 = require("../../../../shared/src/logger/logger");
class KafkaProducer {
    constructor() {
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "payment-service",
            brokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(","),
            retry: {
                // initialRetryTime: 100,
                retries: 0,
                // maxRetryTime: 30000,
                // multiplier: 2,
            },
        });
        this.producer = this.kafka.producer({
            allowAutoTopicCreation: false,
            transactionTimeout: 30000,
            idempotent: true,
            maxInFlightRequests: 5,
        });
    }
    async connect() {
        // await this.producer.connect();
        // this.connected = true;
        // Logger.info("Payment Kafka producer connected");
        try {
            await this.producer.connect();
            this.connected = true;
            logger_1.Logger.info("Kafka producer connected");
        }
        catch (error) {
            // Logger.error("Failed to connect Kafka producer", error);
            console.warn("Kafka not available — running in degraded mode");
            // throw error;
        }
    }
    async disconnect() {
        if (this.connected) {
            await this.producer.disconnect();
            this.connected = false;
            logger_1.Logger.info("Payment Kafka producer disconnected");
        }
    }
    async publishEvent(topic, event) {
        if (!this.connected)
            throw new Error("Kafka producer not connected");
        const message = {
            topic,
            messages: [
                {
                    key: event.data.merchantId || event.id,
                    value: JSON.stringify(event),
                    headers: {
                        "correlation-id": event.correlation_id,
                        "event-type": event.type,
                        source: event.source,
                    },
                    timestamp: new Date(event.timestamp).getTime().toString(),
                },
            ],
        };
        await this.producer.send(message);
        logger_1.Logger.info("Payment event published", {
            topic,
            eventType: event.type,
            eventId: event.id,
        });
    }
    // helpers for specific events
    async publishPaymentIntentCreated(paymentIntentId, merchantId, amount, currency, country) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payment.intent.created",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: {
                paymentIntentId,
                merchantId,
                amount,
                currency,
                country,
            },
        };
        await this.publishEvent("payments.events", event);
    }
    async publishPaymentSucceeded(transactionId, paymentIntentId, merchantId) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payment.succeeded",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: { transactionId, paymentIntentId, merchantId },
        };
        await this.publishEvent("payments.events", event);
    }
    async publishPaymentFailed(paymentIntentId, merchantId, reason) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payment.failed",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: { paymentIntentId, merchantId, reason },
        };
        await this.publishEvent("payments.events", event);
    }
}
exports.KafkaProducer = KafkaProducer;
