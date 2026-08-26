import crypto from "crypto";
import { Kafka, Producer, ProducerRecord } from "kafkajs";
import { Logger } from "@shared/logger/logger";
import { getKafkaConfig } from "@shared/kafka/kafka.config";

export interface MerchantEvent {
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
  private connected = false;

  constructor() {
    this.kafka = new Kafka({
      clientId: "merchant-service",
      ...getKafkaConfig(),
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

      Logger.info("Merchant Kafka producer connected");
    } catch (error) {
      this.connected = false;

      Logger.warn("Kafka not available — merchant service degraded", {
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

  private async publishEvent(
    topic: string,
    event: MerchantEvent,
  ): Promise<void> {
    if (!this.connected) {
      Logger.warn("Kafka not connected - event not published", {
        topic,
        eventType: event.type,
      });

      return;
    }

    const record: ProducerRecord = {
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

    Logger.info("Merchant event published", {
      topic,
      eventType: event.type,
      eventId: event.id,
    });
  }

  async publishSupportTicketCreated(data: {
    ticketId: string;
    userId: string | null;
    merchantId?: string | null;
    requesterEmail?: string | null;
    category: string;
    subject: string;
    createdAt: string;
  }) {
    const event: MerchantEvent = {
      id: crypto.randomUUID(),
      type: "support.ticket.created",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "merchant-service",
      correlation_id: crypto.randomUUID(),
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
