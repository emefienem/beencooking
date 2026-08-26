"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.KafkaProducer = void 0;
const crypto_1 = __importDefault(require("crypto"));
const kafkajs_1 = require("kafkajs");
const logger_1 = require("@shared/logger/logger");
const kafka_config_1 = require("@shared/kafka/kafka.config");
class KafkaProducer {
    constructor() {
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "merchant-service",
            ...(0, kafka_config_1.getKafkaConfig)(),
            retry: {
                retries: 0,
            },
        });
        this.producer = this.kafka.producer({
            allowAutoTopicCreation: false,
            idempotent: true,
            maxInFlightRequests: 5,
            retry: {
                retries: 5,
            },
        });
    }
    async connect() {
        try {
            await this.producer.connect();
            this.connected = true;
            logger_1.Logger.info("Merchant Kafka producer connected");
        }
        catch (error) {
            this.connected = false;
            logger_1.Logger.warn("Kafka not available — merchant service degraded", {
                error,
            });
        }
    }
    async disconnect() {
        if (this.connected) {
            await this.producer.disconnect();
            this.connected = false;
        }
    }
    async publishEvent(topic, event) {
        if (!this.connected) {
            logger_1.Logger.warn("Kafka not connected - event not published", {
                topic,
                eventType: event.type,
            });
            return;
        }
        const record = {
            topic,
            messages: [
                {
                    key: event.data.userId || event.id,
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
        await this.producer.send(record);
        logger_1.Logger.info("Merchant event published", {
            topic,
            eventType: event.type,
            eventId: event.id,
        });
    }
    async publishSupportTicketCreated(data) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "support.ticket.created",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "merchant-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: {
                ticketId: data.ticketId,
                userId: data.userId,
                merchantId: data.merchantId ?? null,
                requesterEmail: data.requesterEmail ?? null,
                category: data.category,
                subject: data.subject,
                createdAt: data.createdAt,
            },
        };
        await this.publishEvent("merchant.events", event);
    }
}
exports.KafkaProducer = KafkaProducer;
