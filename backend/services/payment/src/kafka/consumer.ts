// backend/services/payment/src/kafka/consumer.ts
import { Kafka, Consumer, EachMessagePayload } from "kafkajs";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { Logger } from "@shared/logger/logger";
import { getKafkaConfig } from "@shared/kafka/kafka.config";

export class KafkaConsumer {
  private kafka: Kafka;
  private consumer: Consumer;
  private connected: boolean = false;

  constructor(
    private shardRouter: ShardRouter,
    private redisClient: RedisClient,
  ) {
    this.kafka = new Kafka({
      clientId: "payment-service",
      ...getKafkaConfig(),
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
  async connect(): Promise<boolean> {
    try {
      await this.consumer.connect();
      this.connected = true;
      Logger.info("Webhook Kafka consumer connected");
      return true;
    } catch (error) {
      this.connected = false;
      Logger.warn(
        "Kafka not available - webhook service running in degraded mode",
        { error },
      );
      return false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.consumer.disconnect();
      this.connected = false;
      Logger.info("Kafka consumer disconnected");
    }
  }

  async subscribe(topics: string[]): Promise<void> {
    for (const topic of topics) {
      await this.consumer.subscribe({ topic, fromBeginning: false });
      Logger.info(`Subscribed to topic: ${topic}`);
    }

    await this.consumer.run({
      eachMessage: this.handleMessage.bind(this),
    });
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const { topic, partition, message } = payload;

    try {
      const event = JSON.parse(message.value?.toString() || "{}");

      Logger.info("Received event", {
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
          Logger.warn("Unknown topic", { topic });
      }
    } catch (error) {
      Logger.error("Error processing message", {
        error,
        topic,
        partition,
        offset: message.offset,
      });
      // Don't throw - would stop consumer
    }
  }

  private async handleRiskScore(event: any): Promise<void> {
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

    Logger.info("Risk score updated", { payment_intent_id, score });
  }

  private async handleMerchantTierUpdate(event: any): Promise<void> {
    const { merchant_id, new_tier } = event.data;

    // Invalidate merchant cache
    await this.redisClient.invalidateCache(`merchant:${merchant_id}:*`);

    Logger.info("Merchant tier updated", { merchant_id, new_tier });
  }
}
