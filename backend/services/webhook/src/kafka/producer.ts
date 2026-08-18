// backend/services/webhook/src/kafka/producer.ts
import crypto from "crypto";
import { Kafka, Producer, ProducerRecord } from "kafkajs";
import { Logger } from "@shared/logger/logger";
import { getKafkaConfig } from "@shared/kafka/kafka.config";
import { Environment } from "@shared/generated/prisma";

export class KafkaProducer {
  private kafka: Kafka;
  private producer: Producer;
  private connected = false;

  constructor() {
    this.kafka = new Kafka({
      clientId: "webhook-service-merchant-events",
      ...getKafkaConfig(),
      retry: { retries: 0 },
    });

    this.producer = this.kafka.producer({
      allowAutoTopicCreation: false,
      idempotent: true,
      maxInFlightRequests: 5,
      retry: { retries: 5 },
    });
  }

  async connect(): Promise<void> {
    try {
      await this.producer.connect();
      this.connected = true;
      Logger.info("Merchant-events Kafka producer connected");
    } catch (error) {
      Logger.warn(
        "Kafka not available — merchant events will not be published",
      );
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.producer.disconnect();
      this.connected = false;
    }
  }

  private async publish(
    type: string,
    merchantId: string,
    data: Record<string, any>,
  ): Promise<void> {
    if (!this.connected) {
      Logger.warn("Kafka not connected - merchant event not published", {
        type,
        merchantId,
      });
      return;
    }

    const record: ProducerRecord = {
      topic: "merchant.events",
      messages: [
        {
          key: merchantId,
          value: JSON.stringify({
            id: crypto.randomUUID(),
            type,
            timestamp: new Date().toISOString(),
            version: "1.0",
            source: "webhook-service",
            correlation_id: crypto.randomUUID(),
            data: { merchantId, ...data },
          }),
          headers: { "event-type": type, source: "webhook-service" },
        },
      ],
    };

    await this.producer.send(record);
    Logger.info("Merchant event published", { type, merchantId });
  }

  async publishWebhookConfigured(
    merchantId: string,
    url: string,
    environment: Environment,
  ): Promise<void> {
    await this.publish("merchant.webhook.configured", merchantId, {
      url,
      environment,
    });
  }

  async publishWebhookVerified(
    merchantId: string,
    url: string | null,
    environment: Environment,
  ): Promise<void> {
    await this.publish("merchant.webhook.verified", merchantId, {
      url,
      environment,
    });
  }

  async publishWebhookSecretRotated(
    merchantId: string,
    environment: Environment,
  ): Promise<void> {
    await this.publish("merchant.webhook.secret_rotated", merchantId, {
      environment,
    });
  }
}
