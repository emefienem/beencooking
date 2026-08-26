// backend/services/merchant/src/kafka/consumer.ts
import { Kafka, Consumer, EachMessagePayload } from "kafkajs";
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { NotificationService } from "../service/notification.service";
import { getKafkaConfig } from "@shared/kafka/kafka.config";
import { NotificationType, Environment } from "@shared/generated/prisma";

export class NotificationEventConsumer {
  private kafka: Kafka;
  private consumer: Consumer;
  private connected = false;

  constructor(
    private shardRouter: ShardRouter,
    private notificationService: NotificationService,
  ) {
    this.kafka = new Kafka({
      clientId: "notification-service",
      ...getKafkaConfig(),
      retry: { retries: 0 },
    });

    const environment =
      process.env.NODE_ENV === "production" ? "production" : "development";

    this.consumer = this.kafka.consumer({
      groupId: `notification-service-${environment}`,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
  }

  async connect(): Promise<boolean> {
    try {
      await this.consumer.connect();
      this.connected = true;
      Logger.info("Notification Kafka consumer connected");
      return true;
    } catch (error) {
      this.connected = false;
      Logger.warn(
        "Kafka not available - notification service running in degraded mode",
        { error },
      );
      return false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.consumer.disconnect();
      this.connected = false;
    }
  }

  async subscribeToEvents(): Promise<void> {
    if (!this.connected) {
      Logger.warn("Kafka not connected - cannot subscribe to events");
      return;
    }

    const topics = [
      "payments.events",
      "refunds.events",
      "disputes.events",
      "merchant.events",
    ];

    for (const topic of topics) {
      await this.consumer.subscribe({ topic, fromBeginning: false });
      Logger.info("Notification consumer subscribed to Kafka topic", { topic });
    }

    this.consumer
      .run({ eachMessage: this.handleMessage.bind(this) })
      .catch((error) => {
        Logger.error("Notification Kafka consumer crashed", {
          error: error.message,
          stack: error.stack,
        });
      });
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const { topic, partition, message } = payload;

    try {
      const raw = message.value?.toString();
      if (!raw) throw new Error("Kafka message has no value");
      const event = JSON.parse(raw);

      Logger.info("Notification consumer received event", {
        topic,
        partition,
        offset: message.offset,
        eventType: event.type,
        eventId: event.id,
      });

      await this.routeEvent(event);
    } catch (error: any) {
      Logger.error("Error processing event for notification", {
        error: error.message,
        stack: error.stack,
        topic,
        partition,
        offset: message.offset,
      });
    }
  }

  private async routeEvent(event: any): Promise<void> {
    const { type, data } = event;

    switch (type) {
      case "payment.succeeded":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.PAYMENT_SUCCEEDED,
          title: "Payment received",
          body: `A payment of ${data.amount} ${data.currency ?? ""} succeeded.`,
          metadata: {
            transactionId: data.transactionId,
            paymentIntentId: data.paymentIntentId,
          },
        });
        break;

      case "payment.failed":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.PAYMENT_FAILED,
          title: "Payment failed",
          body: data.reason || "A payment attempt failed.",
          metadata: {
            transactionId: data.transactionId,
            paymentIntentId: data.paymentIntentId,
          },
        });
        break;

      case "payment.refund.created":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.REFUND_CREATED,
          title: "Refund issued",
          body: `A refund of ${data.amount} ${data.currency ?? ""} was issued.`,
          metadata: {
            refundId: data.refundId,
            transactionId: data.transactionId,
          },
        });
        break;

      case "dispute.created":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.DISPUTE_OPENED,
          title: "New dispute opened",
          body: `A customer disputed a charge of ${data.amount} ${data.currency ?? ""}.`,
          metadata: {
            disputeId: data.disputeId,
            transactionId: data.transactionId,
          },
        });
        break;

      case "dispute.response.submitted":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.DISPUTE_RESPONSE_SUBMITTED,
          title: "Dispute response submitted",
          body: `Dispute response ${data.disputeId} was submitted`,
          metadata: { disputeId: data.disputeId },
        });
        break;

      case "dispute.resolved":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.DISPUTE_RESOLVED,
          title:
            data.outcome === "MERCHANT_WON" ? "Dispute won" : "Dispute lost",
          body: `Dispute ${data.disputeId} was resolved: ${data.outcome}.`,
          metadata: { disputeId: data.disputeId },
        });
        break;

      case "payout.succeeded":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.PAYOUT_SUCCEEDED,
          title: "Payout completed",
          body: `${data.amount} ${data.currency ?? ""} was sent to your bank account.`,
          metadata: { payoutId: data.payoutId },
        });
        break;

      case "payout.failed":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.PAYOUT_FAILED,
          title: "Payout failed",
          body: "A payout to your bank account could not be completed.",
          metadata: { payoutId: data.payoutId },
        });
        break;

      // NEW — these three only exist because of the WebhookConfigService
      // edit below, which publishes them for the first time.
      case "merchant.webhook.configured":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.WEBHOOK_CONFIGURED,
          title: "Webhook endpoint configured",
          body: `A webhook endpoint was set for ${data.environment}. Verify it to start receiving events.`,
          metadata: { url: data.url },
        });
        break;

      case "merchant.webhook.verified":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.WEBHOOK_VERIFIED,
          title: "Webhook verified",
          body: `Your ${data.environment} webhook endpoint was successfully verified.`,
          metadata: { url: data.url },
        });
        break;

      case "merchant.webhook.secret_rotated":
        await this.notify(data.merchantId, data.environment, {
          type: NotificationType.WEBHOOK_SECRET_ROTATED,
          title: "Webhook secret rotated",
          body: `Your ${data.environment} webhook signing secret was rotated. The old secret stays valid for 24 hours.`,
          metadata: {},
        });
        break;

      default:
        // Not every event needs a bell-icon notification (payment.intent.created
        // is high-frequency and low-signal, for example) — silently skip.
        break;
    }
  }

  private async notify(
    merchantId: string | undefined,
    environment: Environment | string | undefined,
    input: {
      type: NotificationType;
      title: string;
      body: string;
      metadata?: Record<string, any>;
    },
  ): Promise<void> {
    if (!merchantId) {
      Logger.warn("Notification event missing merchantId, skipping", {
        type: input.type,
      });
      return;
    }

    const merchant = await this.shardRouter.executeGlobal((db) =>
      db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      }),
    );
    if (!merchant) {
      Logger.warn("Notification consumer: merchant not found", { merchantId });
      return;
    }

    try {
      await this.notificationService.create({
        merchantId,
        merchantUserId: merchant.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        environment:
          environment === "LIVE"
            ? Environment.LIVE
            : environment === "TEST"
              ? Environment.TEST
              : undefined,
        metadata: input.metadata,
      });
    } catch (err: any) {
      Logger.error("Failed to persist notification", {
        error: err.message,
        merchantId,
        type: input.type,
      });
    }
  }
}
