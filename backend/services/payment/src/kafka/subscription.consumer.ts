// services/payment/src/kafka/subscription.consumer.ts

import { Kafka, Consumer, EachMessagePayload } from "kafkajs";
import { CustomerSubscriptionService } from "../service/customer-subscription.service";
import { Logger } from "@shared/logger/logger";
import { getKafkaConfig } from "@shared/kafka/kafka.config";

export class SubscriptionEventConsumer {
  private kafka: Kafka;
  private consumer: Consumer;
  private connected = false;

  constructor(
    private subscriptionService: CustomerSubscriptionService,
    private brokers: string[] = ["localhost:9092"],
  ) {
    this.kafka = new Kafka({
      clientId: "subscription-service",
      ...getKafkaConfig(),
    });

    const environment =
      process.env.NODE_ENV === "production" ? "production" : "development";

    this.consumer = this.kafka.consumer({
      groupId: `subscription-service-${environment}`,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
  }

  async connect(): Promise<void> {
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

      Logger.info("Subscription Kafka consumer started");
    } catch (error) {
      Logger.error("Failed to start subscription Kafka consumer", {
        error,
      });
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.consumer.disconnect();
      this.connected = false;
    }
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const { message, topic, partition } = payload;

    try {
      if (!message.value) return;

      const event = JSON.parse(message.value.toString());

      Logger.info("Subscription service received event", {
        topic,
        partition,
        eventId: event.id,
        eventType: event.type,
      });

      if (event.type !== "payment.intent.finalized") {
        return;
      }

      await this.handlePaymentIntentFinalized(event.data);
    } catch (error: any) {
      Logger.error("Failed to process subscription event", {
        error: error.message,
        topic,
        partition,
        offset: message.offset,
      });

      throw error;
    }
  }

  private async handlePaymentIntentFinalized(data: {
    paymentIntentId: string;
    subscriptionId: string;
    merchantId: string;
    merchantUserId: string;
    succeeded: boolean;
  }): Promise<void> {
    await this.subscriptionService.handlePaymentIntentFinalized({
      paymentIntentId: data.paymentIntentId,
      subscriptionId: data.subscriptionId,
      merchantId: data.merchantId,
      merchantUserId: data.merchantUserId,
      succeeded: data.succeeded,
    });
  }
}
