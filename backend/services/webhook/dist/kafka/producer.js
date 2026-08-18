"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.KafkaProducer = void 0;
// backend/services/webhook/src/kafka/producer.ts
const crypto_1 = __importDefault(require("crypto"));
const kafkajs_1 = require("kafkajs");
const logger_1 = require("@shared/logger/logger");
const kafka_config_1 = require("@shared/kafka/kafka.config");
class KafkaProducer {
    constructor() {
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "webhook-service-merchant-events",
            ...(0, kafka_config_1.getKafkaConfig)(),
            retry: { retries: 0 },
        });
        this.producer = this.kafka.producer({
            allowAutoTopicCreation: false,
            idempotent: true,
            maxInFlightRequests: 5,
            retry: { retries: 5 },
        });
    }
    async connect() {
        try {
            await this.producer.connect();
            this.connected = true;
            logger_1.Logger.info("Merchant-events Kafka producer connected");
        }
        catch (error) {
            logger_1.Logger.warn("Kafka not available — merchant events will not be published");
        }
    }
    async disconnect() {
        if (this.connected) {
            await this.producer.disconnect();
            this.connected = false;
        }
    }
    async publish(type, merchantId, data) {
        if (!this.connected) {
            logger_1.Logger.warn("Kafka not connected - merchant event not published", {
                type,
                merchantId,
            });
            return;
        }
        const record = {
            topic: "merchant.events",
            messages: [
                {
                    key: merchantId,
                    value: JSON.stringify({
                        id: crypto_1.default.randomUUID(),
                        type,
                        timestamp: new Date().toISOString(),
                        version: "1.0",
                        source: "webhook-service",
                        correlation_id: crypto_1.default.randomUUID(),
                        data: { merchantId, ...data },
                    }),
                    headers: { "event-type": type, source: "webhook-service" },
                },
            ],
        };
        await this.producer.send(record);
        logger_1.Logger.info("Merchant event published", { type, merchantId });
    }
    async publishWebhookConfigured(merchantId, url, environment) {
        await this.publish("merchant.webhook.configured", merchantId, {
            url,
            environment,
        });
    }
    async publishWebhookVerified(merchantId, url, environment) {
        await this.publish("merchant.webhook.verified", merchantId, {
            url,
            environment,
        });
    }
    async publishWebhookSecretRotated(merchantId, environment) {
        await this.publish("merchant.webhook.secret_rotated", merchantId, {
            environment,
        });
    }
}
exports.KafkaProducer = KafkaProducer;
