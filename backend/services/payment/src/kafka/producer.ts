// backend/services/payment/src/kafka/producer.ts
import crypto from "crypto";
import { Kafka, Producer, ProducerRecord } from "kafkajs";
import { Logger } from "../../../../shared/src/logger/logger";

export interface PaymentEvent {
  id: string;
  type: string;
  timestamp: string;
  version: string;
  source: string;
  correlation_id: string;
  data: Record<string, any>;
}

export class KafkaProducer {
  private kafka: Kafka;
  private producer: Producer;
  private connected: boolean = false;

  constructor() {
    this.kafka = new Kafka({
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

  async connect(): Promise<void> {
    // await this.producer.connect();
    // this.connected = true;
    // Logger.info("Payment Kafka producer connected");
    try {
      await this.producer.connect();
      this.connected = true;
      Logger.info("Kafka producer connected");
    } catch (error) {
      // Logger.error("Failed to connect Kafka producer", error);
      console.warn("Kafka not available — running in degraded mode");
      // throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.producer.disconnect();
      this.connected = false;
      Logger.info("Payment Kafka producer disconnected");
    }
  }

  async publishEvent(topic: string, event: PaymentEvent): Promise<void> {
    if (!this.connected) throw new Error("Kafka producer not connected");

    const message: ProducerRecord = {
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
    Logger.info("Payment event published", {
      topic,
      eventType: event.type,
      eventId: event.id,
    });
  }

  // helpers for specific events
  async publishPaymentIntentCreated(
    paymentIntentId: string,
    merchantId: string,
    amount: number,
    currency: string,
    country?: string
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "payment.intent.created",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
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

  async publishPaymentSucceeded(
    transactionId: string,
    paymentIntentId: string,
    merchantId: string
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "payment.succeeded",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
      data: { transactionId, paymentIntentId, merchantId },
    };
    await this.publishEvent("payments.events", event);
  }

  async publishPaymentFailed(
    paymentIntentId: string,
    merchantId: string,
    reason: string
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "payment.failed",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
      data: { paymentIntentId, merchantId, reason },
    };
    await this.publishEvent("payments.events", event);
  }
}
