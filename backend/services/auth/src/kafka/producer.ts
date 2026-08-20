// backend/services/auth/src/kafka/producer.ts
import crypto from "crypto";
import { Kafka, Producer, ProducerRecord } from "kafkajs";
import { Logger } from "@shared/logger/logger";
import { getKafkaConfig } from "@shared/kafka/kafka.config";

export interface AuthEvent {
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
      clientId: "auth-service",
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

  async connect(): Promise<void> {
    try {
      await this.producer.connect();
      this.connected = true;
      Logger.info("Auth Kafka producer connected");
    } catch (error) {
      this.connected = false;
      Logger.warn(
        "Kafka not available — auth service running in degraded mode",
        { error },
      );
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.producer.disconnect();
      this.connected = false;
      Logger.info("Auth Kafka producer disconnected");
    }
  }

  async publishEvent(topic: string, event: AuthEvent): Promise<void> {
    if (!this.connected) {
      Logger.warn("Kafka not connected - auth event not published", {
        topic,
        eventType: event.type,
      });
      return;
    }

    const message: ProducerRecord = {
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
    Logger.info("Auth event published", {
      topic,
      eventType: event.type,
      eventId: event.id,
    });
  }

  // ==================== AUTH EVENTS ====================
  async publishUserSignUp(data: {
    userId: string;
    email: string;
  }): Promise<void> {
    const event: AuthEvent = {
      id: crypto.randomUUID(),
      type: "user.signup",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "auth-service",
      correlation_id: crypto.randomUUID(),
      data,
    };
    await this.publishEvent("auth.events", event);
  }

  async publishSuspiciousLogin(data: {
    userId: string;
    email: string;
    timestamp: string;
    ipAddress?: string;
    location?: string;
    device?: string;
    reason?: string;
  }): Promise<void> {
    const event: AuthEvent = {
      id: crypto.randomUUID(),
      type: "user.login",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "auth-service",
      correlation_id: crypto.randomUUID(),
      data,
    };
    await this.publishEvent("auth.events", event);
  }

  async publishPasswordResetRequested(data: {
    userId: string;
    email: string;
    resetToken: string;
    expiresInMinutes: number;
  }): Promise<void> {
    const event: AuthEvent = {
      id: crypto.randomUUID(),
      type: "password.reset.requested",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "auth-service",
      correlation_id: crypto.randomUUID(),
      data,
    };
    await this.publishEvent("auth.events", event);
  }

  async publishPasswordChanged(data: {
    userId: string;
    email: string;
    timestamp: string;
  }): Promise<void> {
    const event: AuthEvent = {
      id: crypto.randomUUID(),
      type: "password.changed",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "auth-service",
      correlation_id: crypto.randomUUID(),
      data,
    };
    await this.publishEvent("auth.events", event);
  }

  async publishTwoFactorToggled(data: {
    userId: string;
    email: string;
    enabled: boolean;
    timestamp: string;
  }): Promise<void> {
    const event: AuthEvent = {
      id: crypto.randomUUID(),
      type: "2fa.toggled",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "auth-service",
      correlation_id: crypto.randomUUID(),
      data,
    };
    await this.publishEvent("auth.events", event);
  }
}
