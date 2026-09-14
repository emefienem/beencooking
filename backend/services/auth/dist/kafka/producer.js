"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.KafkaProducer = void 0;
// backend/services/auth/src/kafka/producer.ts
const crypto_1 = __importDefault(require("crypto"));
const kafkajs_1 = require("kafkajs");
const logger_1 = require("@shared/logger/logger");
const kafka_config_1 = require("@shared/kafka/kafka.config");
class KafkaProducer {
    constructor() {
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "auth-service",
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
            logger_1.Logger.info("Auth Kafka producer connected");
        }
        catch (error) {
            this.connected = false;
            logger_1.Logger.warn("Kafka not available — auth service running in degraded mode", { error });
        }
    }
    async disconnect() {
        if (this.connected) {
            await this.producer.disconnect();
            this.connected = false;
            logger_1.Logger.info("Auth Kafka producer disconnected");
        }
    }
    async publishEvent(topic, event) {
        if (!this.connected) {
            logger_1.Logger.warn("Kafka not connected - auth event not published", {
                topic,
                eventType: event.type,
            });
            return;
        }
        const message = {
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
        await this.producer.send(message);
        logger_1.Logger.info("Auth event published", {
            topic,
            eventType: event.type,
            eventId: event.id,
        });
    }
    // ==================== AUTH EVENTS ====================
    async publishUserSignUp(data) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "user.signup",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "auth-service",
            correlation_id: crypto_1.default.randomUUID(),
            data,
        };
        await this.publishEvent("auth.events", event);
    }
    async publishSuspiciousLogin(data) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "user.login",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "auth-service",
            correlation_id: crypto_1.default.randomUUID(),
            data,
        };
        await this.publishEvent("auth.events", event);
    }
    async publishPasswordResetRequested(data) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "password.reset.requested",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "auth-service",
            correlation_id: crypto_1.default.randomUUID(),
            data,
        };
        await this.publishEvent("auth.events", event);
    }
    async publishPasswordChanged(data) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "password.changed",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "auth-service",
            correlation_id: crypto_1.default.randomUUID(),
            data,
        };
        await this.publishEvent("auth.events", event);
    }
    async publishTwoFactorToggled(data) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "2fa.toggled",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "auth-service",
            correlation_id: crypto_1.default.randomUUID(),
            data,
        };
        await this.publishEvent("auth.events", event);
    }
}
exports.KafkaProducer = KafkaProducer;
