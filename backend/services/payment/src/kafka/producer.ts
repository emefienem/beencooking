// backend/services/payment/src/kafka/producer.ts

import crypto from "crypto";
import { Kafka, Producer, ProducerRecord } from "kafkajs";
import { Logger } from "../../../../shared/src/logger/logger";
import { getKafkaConfig } from "@shared/kafka/kafka.config";
import { PaymentFinalizationOutcome } from "src/types/payment.types";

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
      Logger.info("Kafka producer connected");
    } catch (error) {
      console.warn("Kafka not available — running in degraded mode");
      // Don't throw - allow service to run without Kafka
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.producer.disconnect();
      this.connected = false;
      Logger.info("Kafka producer disconnected");
    }
  }

  async publishEvent(topic: string, event: PaymentEvent): Promise<void> {
    if (!this.connected) {
      Logger.warn("Kafka not connected - event not published", {
        topic,
        eventType: event.type,
      });
      return;
    }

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

    const result = await this.producer.send(message);
    Logger.info("Payment event published", {
      topic,
      eventType: event.type,
      eventId: event.id,
      result,
    });
  }

  // Payment Intent Events
  async publishPaymentIntentCreated(
    paymentIntentId: string,
    merchantId: string,
    amount: number,
    currency: string,
    country?: string,
    additionalData?: {
      riskScore?: number;
      riskLevel?: string;
      merchantCustomerRef?: string;
      environment?: string;
    },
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
        ...additionalData,
      },
    };
    await this.publishEvent("payments.events", event);
  }

  // Payment Succeeded Event
  async publishPaymentSucceeded(
    transactionId: string,
    paymentIntentId: string,
    merchantId: string,
    additionalData?: {
      amount?: number;
      netAmount?: number;
      currency?: string;
      paymentMethod?: string;
      merchantCustomerRef: string | null;
      environment?: string;
      processedAt?: Date;
    },
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "payment.succeeded",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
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
  async publishPaymentFailed(
    paymentIntentId: string,
    merchantId: string,
    reason: string,
    additionalData?: {
      transactionId?: string;
      amount?: number;
      currency?: string;
      failureCode?: string;
      environment?: string;
    },
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "payment.failed",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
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
  async publishPaymentCancelled(
    paymentIntentId: string,
    merchantId: string,
    additionalData?: {
      amount?: number;
      currency?: string;
      environment?: string;
    },
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "payment.cancelled",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
      data: {
        paymentIntentId,
        merchantId,
        ...additionalData,
      },
    };
    await this.publishEvent("payments.events", event);
  }

  // Refund Events
  async publishRefundCreated(
    refundId: string,
    transactionId: string,
    merchantId: string,
    amount: number,
    currency: string,
    reason: string,
    environment: string,
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "payment.refund.created",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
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
  async publishDisputeCreated(
    disputeId: string,
    transactionId: string,
    merchantId: string,
    amount: number,
    currency: string,
    reason: string,
    environment: string,
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "dispute.created",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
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

  async publishDisputeResolved(
    disputeId: string,
    transactionId: string,
    merchantId: string,
    outcome: string,
    environment: string,
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "dispute.resolved",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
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

  async publishDisputeResponseSubmitted(
    disputeId: string,
    transactionId: string,
    merchantId: string,
    response: string,
    evidenceIds: string[],
    environment: string,
  ) {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
      type: "dispute.response.submitted",
      timestamp: new Date().toISOString(),
      version: "1.0",
      source: "payment-service",
      correlation_id: crypto.randomUUID(),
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

  async publishPaymentIntentFinalized(
    paymentIntentId: string,
    subscriptionId: string,
    merchantId: string,
    merchantUserId: string,
    outcome: PaymentFinalizationOutcome,
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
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
  async publishPayoutSucceeded(
    payoutId: string,
    merchantId: string,
    amount: number,
    currency: string,
    environment: string,
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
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

  async publishPayoutFailed(
    payoutId: string,
    merchantId: string,
    amount: number,
    currency: string,
    environment: string,
  ): Promise<void> {
    const event: PaymentEvent = {
      id: crypto.randomUUID(),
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
