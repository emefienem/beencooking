// backend/services/webhook/src/kafka/webhook.consumer.ts
import { Kafka, Consumer, EachMessagePayload } from "kafkajs";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { Logger } from "@shared/logger/logger";

import { Environment } from "@shared/generated/prisma";
import { WebhookService } from "../service/webhook.service";
import { getKafkaConfig } from "@shared/kafka/kafka.config";

export class WebhookEventConsumer {
  private kafka: Kafka;
  private consumer: Consumer;
  private connected: boolean = false;

  constructor(
    private shardRouter: ShardRouter,
    private redisClient: RedisClient,
    private webhookService: WebhookService,
  ) {
    this.kafka = new Kafka({
      clientId: "webhook-service",
      ...getKafkaConfig(),
      retry: {
        retries: 0,
      },
    });

    const environment =
      process.env.NODE_ENV === "production" ? "production" : "development";

    this.consumer = this.kafka.consumer({
      groupId: `webhook-service-${environment}`,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
  }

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
      Logger.info("Webhook Kafka consumer disconnected");
    }
  }

  async subscribeToEvents(): Promise<void> {
    if (!this.connected) {
      Logger.warn("Kafka not connected - cannot subscribe to events");
      return;
    }

    const topics = ["payments.events", "refunds.events", "disputes.events"];

    for (const topic of topics) {
      await this.consumer.subscribe({
        topic,
        fromBeginning: false,
      });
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

      Logger.info("Received webhook event", {
        topic,
        partition,
        eventType: event.type,
        eventId: event.id,
        offset: message.offset,
      });

      // Route to appropriate webhook handler
      await this.routeEvent(event);
    } catch (error) {
      Logger.error("Error processing webhook event", {
        error,
        topic,
        partition,
        offset: message.offset,
      });
      // Don't throw - would stop consumer
    }
  }

  private async routeEvent(event: any): Promise<void> {
    const { type, data } = event;

    // Determine environment from event data
    const environment = this.getEnvironment(event);

    switch (type) {
      case "payment.intent.created":
        await this.handlePaymentIntentCreated(data, environment);
        break;

      case "payment.intent.finalized":
        await this.handlePaymentIntentFinalized(data, environment);
        break;

      case "payment.succeeded":
        await this.handlePaymentSucceeded(data, environment);
        break;

      case "payment.failed":
        await this.handlePaymentFailed(data, environment);
        break;

      case "payment.cancelled":
        await this.handlePaymentCancelled(data, environment);
        break;

      case "payment.refund":
        await this.handleRefundCreated(data, environment);
        break;

      case "dispute.created":
        await this.handleDisputeCreated(data, environment);
        break;

      case "dispute.resolved":
        await this.handleDisputeResolved(data, environment);
        break;

      case "payout.succeeded":
        await this.handlePayoutSucceeded(data, environment);
        break;

      case "payout.failed":
        await this.handlePayoutFailed(data, environment);
        break;

      default:
        Logger.warn("Unknown event type", { type, eventId: event.id });
    }
  }

  private getEnvironment(event: any): Environment {
    // Extract environment from event data or default to TEST
    const env = event.data?.environment || event.data?.env || "TEST";
    return env === "LIVE" ? Environment.LIVE : Environment.TEST;
  }

  // ==================== EVENT HANDLERS ====================

  private async handlePaymentIntentCreated(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing payment intent created webhook", {
      paymentIntentId: data.paymentIntentId,
      merchantId: data.merchantId,
    });

    await this.webhookService.sendWebhook(
      {
        event: this.webhookService.EVENTS.PAYMENT_INTENT_CREATED,
        merchantId: data.merchantId,
        // transactionId: data.paymentIntentId,
        data: {
          id: data.paymentIntentId,
          amount: data.amount,
          currency: data.currency,
          environment: environment,
          riskScore: data.riskScore,
          riskLevel: data.riskLevel,
          merchantCustomerRef: data.merchantCustomerRef,
          country: data.country,
        },
      },
      environment,
    );
  }

  private async handlePaymentIntentFinalized(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing payment intent finalized webhook", {
      paymentIntentId: data.paymentIntentId,
      merchantId: data.merchantId,
    });

    await this.webhookService.sendWebhook(
      {
        event: this.webhookService.EVENTS.PAYMENT_INTENT_FINALIZED,
        merchantId: data.merchantId,
        // transactionId: data.paymentIntentId,
        data: {
          id: data.paymentIntentId,
          merchantUserId: data.merchantUserId,
          amount: data.subscriptionId,
          currency: data.currency,
          environment: environment,
          outcome: data.outcome,
        },
      },
      environment,
    );
  }

  private async handlePaymentSucceeded(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing payment succeeded webhook", {
      transactionId: data.transactionId,
      merchantId: data.merchantId,
    });

    await this.webhookService.sendPaymentSucceeded(
      data.transactionId,
      environment,
    );
  }

  private async handlePaymentFailed(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing payment failed webhook", {
      paymentIntentId: data.paymentIntentId,
      merchantId: data.merchantId,
      reason: data.reason,
    });

    await this.webhookService.sendPaymentFailed(
      data.transactionId || data.paymentIntentId,
      environment,
    );
  }

  private async handlePaymentCancelled(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing payment cancelled webhook", {
      paymentIntentId: data.paymentIntentId,
      merchantId: data.merchantId,
    });

    await this.webhookService.sendWebhook(
      {
        event: this.webhookService.EVENTS.PAYMENT_CANCELLED,
        merchantId: data.merchantId,
        // transactionId: data.paymentIntentId,
        data: {
          id: data.paymentIntentId,
          amount: data.amount,
          currency: data.currency,
        },
      },
      environment,
    );
  }

  private async handleRefundCreated(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing refund created webhook", {
      refundId: data.refundId,
      merchantId: data.merchantId,
    });

    await this.webhookService.sendRefundCreated(data.refundId, environment);
  }

  private async handleDisputeCreated(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing dispute created webhook", {
      disputeId: data.disputeId,
      merchantId: data.merchantId,
    });

    await this.webhookService.sendWebhook(
      {
        event: this.webhookService.EVENTS.DISPUTED_OPEN,
        merchantId: data.merchantId,
        transactionId: data.transactionId,
        data: {
          id: data.disputeId,
          transactionId: data.transactionId,
          amount: data.amount,
          currency: data.currency,
          reason: data.reason,
          status: "OPEN",
        },
      },
      environment,
    );
  }

  private async handleDisputeResolved(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing dispute resolved webhook", {
      disputeId: data.disputeId,
      merchantId: data.merchantId,
      outcome: data.outcome,
    });

    const event =
      data.outcome === "WON"
        ? this.webhookService.EVENTS.DISPUTED_WON
        : this.webhookService.EVENTS.DISPUTED_LOST;

    await this.webhookService.sendWebhook(
      {
        event,
        merchantId: data.merchantId,
        transactionId: data.transactionId,
        data: {
          id: data.disputeId,
          transactionId: data.transactionId,
          outcome: data.outcome,
          resolvedAt: new Date().toISOString(),
        },
      },
      environment,
    );
  }

  private async handlePayoutSucceeded(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing payout succeeded webhook", {
      payoutId: data.payoutId,
      merchantId: data.merchantId,
    });

    await this.webhookService.sendWebhook(
      {
        event: this.webhookService.EVENTS.PAYOUT_SUCCEEDED,
        merchantId: data.merchantId,
        data: {
          id: data.payoutId,
          payoutId: data.payoutId,
          amount: data.amount,
          currency: data.currency,
          environment,
          status: "SUCCEEDED",
        },
      },
      environment,
    );
  }

  private async handlePayoutFailed(
    data: any,
    environment: Environment,
  ): Promise<void> {
    Logger.info("Processing payout failed webhook", {
      payoutId: data.payoutId,
      merchantId: data.merchantId,
    });

    await this.webhookService.sendWebhook(
      {
        event: this.webhookService.EVENTS.PAYOUT_FAILED,
        merchantId: data.merchantId,
        data: {
          id: data.payoutId,
          payoutId: data.payoutId,
          amount: data.amount,
          currency: data.currency,
          environment,
          status: "FAILED",
        },
      },
      environment,
    );
  }
}
