"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.KafkaConsumer = void 0;
// backend/services/payment/src/kafka/consumer.ts
const kafkajs_1 = require("kafkajs");
const logger_1 = require("@shared/logger/logger");
const kafka_config_1 = require("@shared/kafka/kafka.config");
class KafkaConsumer {
    constructor(shardRouter, redisClient) {
        this.shardRouter = shardRouter;
        this.redisClient = redisClient;
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "payment-service",
            ...(0, kafka_config_1.getKafkaConfig)(),
            retry: {
                retries: 0,
            },
        });
        this.consumer = this.kafka.consumer({
            groupId: "payment-service-group",
            sessionTimeout: 30000,
            heartbeatInterval: 3000,
        });
    }
    // async connect(): Promise<void> {
    //   // await this.consumer.connect();
    //   // this.connected = true;
    //   // Logger.info("Kafka consumer connected");
    //   try {
    //     await this.consumer.connect();
    //     this.connected = true;
    //     Logger.info("Kafka consumer connected");
    //   } catch (error) {
    //     // Logger.error("Failed to connect Kafka producer", error);
    //     console.warn("Kafka not available — running in degraded mode");
    //     // throw error;
    //   }
    // }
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
            logger_1.Logger.info("Kafka consumer disconnected");
        }
    }
    async subscribe(topics) {
        for (const topic of topics) {
            await this.consumer.subscribe({ topic, fromBeginning: false });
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
            logger_1.Logger.info("Received event", {
                topic,
                partition,
                eventType: event.type,
                eventId: event.id,
            });
            // Route to appropriate handler
            switch (topic) {
                case "risk.scores":
                    await this.handleRiskScore(event);
                    break;
                case "merchant.tier.updated":
                    await this.handleMerchantTierUpdate(event);
                    break;
                default:
                    logger_1.Logger.warn("Unknown topic", { topic });
            }
        }
        catch (error) {
            logger_1.Logger.error("Error processing message", {
                error,
                topic,
                partition,
                offset: message.offset,
            });
            // Don't throw - would stop consumer
        }
    }
    async handleRiskScore(event) {
        const { payment_intent_id, merchant_id, score } = event.data;
        await this.shardRouter.executeScoped(merchant_id, async (client) => {
            await client.paymentIntent.update({
                where: { id: payment_intent_id },
                data: {
                    riskScore: score,
                },
            });
        });
        // Invalidate cache
        await this.redisClient.invalidateCache(`payment:${payment_intent_id}:*`);
        logger_1.Logger.info("Risk score updated", { payment_intent_id, score });
    }
    async handleMerchantTierUpdate(event) {
        const { merchant_id, new_tier } = event.data;
        // Invalidate merchant cache
        await this.redisClient.invalidateCache(`merchant:${merchant_id}:*`);
        logger_1.Logger.info("Merchant tier updated", { merchant_id, new_tier });
    }
}
exports.KafkaConsumer = KafkaConsumer;
