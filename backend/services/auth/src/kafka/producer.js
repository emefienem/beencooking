"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.KafkaProducer = void 0;
// backend/services/auth/src/kafka/producer.ts
const kafkajs_1 = require("kafkajs");
const logger_1 = require("@shared/logger/logger");
class KafkaProducer {
    constructor() {
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "auth-service",
            brokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(","),
            retry: {
                // initialRetryTime: 100,
                retries: 0, // change to 8 later
                // maxRetryTime: 30000,
                // multiplier: 2,
            },
        });
        this.producer = this.kafka.producer({
            allowAutoTopicCreation: false,
            transactionTimeout: 30000,
            idempotent: true, // exactly-once semantics
            maxInFlightRequests: 5,
            //   compression: 1 // GZIP
            createPartitioner: kafkajs_1.Partitioners.LegacyPartitioner,
        });
    }
    async connect() {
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
            logger_1.Logger.info("Kafka producer disconnected");
        }
    }
    async publishEvent(topic, event) {
        if (!this.connected) {
            throw new Error("Kafka producer not connected");
        }
        const message = {
            topic,
            messages: [
                {
                    key: event.data.user_id || event.id,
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
        try {
            await this.producer.send(message);
            logger_1.Logger.info("Event published", {
                topic,
                eventType: event.type,
                eventId: event.id,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to publish event", { error, topic, event });
            throw error;
        }
    }
    // helper methods for specific events
    async publishUserRegistered(userId, email, role, correlationId) {
        const event = {
            id: crypto.randomUUID(),
            type: "user.registered",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "auth-service",
            correlation_id: correlationId,
            data: {
                user_id: userId,
                email,
                role,
                registered_at: new Date().toISOString(),
            },
        };
        await this.publishEvent("auth.events", event);
    }
    async publishUserLoggedIn(userId, email, ipAddress, deviceId, correlationId) {
        const event = {
            id: crypto.randomUUID(),
            type: "user.logged_in",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "auth-service",
            correlation_id: correlationId,
            data: {
                user_id: userId,
                email,
                logged_in_at: new Date().toISOString(),
            },
            metadata: {
                ip_address: ipAddress,
                device_id: deviceId,
            },
        };
        await this.publishEvent("auth.events", event);
    }
    async publish2FAEnabled(userId, correlationId) {
        const event = {
            id: crypto.randomUUID(),
            type: "2fa.enabled",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "auth-service",
            correlation_id: correlationId,
            data: {
                user_id: userId,
                enabled_at: new Date().toISOString(),
            },
        };
        await this.publishEvent("auth.events", event);
    }
}
exports.KafkaProducer = KafkaProducer;
