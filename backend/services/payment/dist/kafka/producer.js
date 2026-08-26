"use strict";
// backend/services/payment/src/kafka/producer.ts
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.KafkaProducer = void 0;
const crypto_1 = __importDefault(require("crypto"));
const kafkajs_1 = require("kafkajs");
const logger_1 = require("../../../../shared/src/logger/logger");
const kafka_config_1 = require("@shared/kafka/kafka.config");
class KafkaProducer {
    constructor() {
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "payment-service",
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
            logger_1.Logger.info("Kafka producer connected");
        }
        catch (error) {
            console.warn("Kafka not available — running in degraded mode");
            // Don't throw - allow service to run without Kafka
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
            logger_1.Logger.warn("Kafka not connected - event not published", {
                topic,
                eventType: event.type,
            });
            return;
        }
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
        const result = await this.producer.send(message);
        logger_1.Logger.info("Payment event published", {
            topic,
            eventType: event.type,
            eventId: event.id,
            result,
        });
    }
    // Payment Intent Events
    async publishPaymentIntentCreated(paymentIntentId, merchantId, amount, currency, country, additionalData) {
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
                ...additionalData,
            },
        };
        await this.publishEvent("payments.events", event);
    }
    // Payment Succeeded Event
    async publishPaymentSucceeded(transactionId, paymentIntentId, merchantId, additionalData) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payment.succeeded",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: {
                transactionId,
                paymentIntentId,
                merchantId,
                ...additionalData,
                processedAt: additionalData?.processedAt?.toISOString(),
            },
        };
        await this.publishEvent("payments.events", event);
    }
    // Payment Failed Event
    async publishPaymentFailed(paymentIntentId, merchantId, reason, additionalData) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payment.failed",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: {
                paymentIntentId,
                merchantId,
                reason,
                ...additionalData,
            },
        };
        await this.publishEvent("payments.events", event);
    }
    // Payment Cancelled Event
    async publishPaymentCancelled(paymentIntentId, merchantId, additionalData) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payment.cancelled",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: {
                paymentIntentId,
                merchantId,
                ...additionalData,
            },
        };
        await this.publishEvent("payments.events", event);
    }
    // Refund Events
    async publishRefundCreated(refundId, transactionId, merchantId, amount, currency, reason, environment) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payment.refund.created",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: {
                refundId,
                transactionId,
                merchantId,
                amount,
                currency,
                reason,
                environment,
            },
        };
        await this.publishEvent("refunds.events", event);
    }
    // Dispute Events
    async publishDisputeCreated(disputeId, transactionId, merchantId, amount, currency, reason, environment) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "dispute.created",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: {
                disputeId,
                transactionId,
                merchantId,
                amount,
                currency,
                reason,
                environment,
            },
        };
        await this.publishEvent("disputes.events", event);
    }
    async publishDisputeResolved(disputeId, transactionId, merchantId, outcome, environment) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "dispute.resolved",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: {
                disputeId,
                transactionId,
                merchantId,
                outcome,
                environment,
            },
        };
        await this.publishEvent("disputes.events", event);
    }
    async publishDisputeResponseSubmitted(disputeId, transactionId, merchantId, response, evidenceIds, environment) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "dispute.response.submitted",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: crypto_1.default.randomUUID(),
            data: {
                disputeId,
                transactionId,
                merchantId,
                response,
                evidenceIds,
                environment,
            },
        };
        await this.publishEvent("disputes.events", event);
    }
    async publishPaymentIntentFinalized(paymentIntentId, subscriptionId, merchantId, merchantUserId, outcome) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payment.intent.finalized",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: paymentIntentId,
            data: {
                paymentIntentId,
                subscriptionId,
                merchantId,
                merchantUserId,
                outcome,
            },
        };
        await this.publishEvent("payments.events", event);
    }
    // Payout Succeeded Event
    async publishPayoutSucceeded(payoutId, merchantId, amount, currency, environment) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payout.succeeded",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: payoutId,
            data: {
                payoutId,
                merchantId,
                amount,
                currency,
                environment,
            },
        };
        await this.publishEvent("payments.events", event);
    }
    async publishPayoutFailed(payoutId, merchantId, amount, currency, environment) {
        const event = {
            id: crypto_1.default.randomUUID(),
            type: "payout.failed",
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "payment-service",
            correlation_id: payoutId,
            data: {
                payoutId,
                merchantId,
                amount,
                currency,
                environment,
            },
        };
        await this.publishEvent("payments.events", event);
    }
}
exports.KafkaProducer = KafkaProducer;
