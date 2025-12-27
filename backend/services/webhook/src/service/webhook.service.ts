// backend/services/webhook/src/service/webhook.service.ts
import { Logger } from "@shared/logger/logger";
import crypto from "crypto";
import { ShardRouter } from "@shared/database/shard-router";
import { WebhookEvent, WebhookUpdateData } from "../types/webhook.types";
import { EncryptionService } from "@shared/utils/encryption.service";
import { WebhookSigner } from "../webhook.signer";
import { WebhookStatus } from "@shared/generated/prisma";

export class WebhookService {
  private static shardRouter: ShardRouter;
  constructor(private shardRouter: ShardRouter) {}

  static initialize(shardRouter: ShardRouter) {
    this.shardRouter = shardRouter;
    Logger.info("WebhookService initialized with ShardRouter");
  }

  private static readonly MAX_ATTEMPTS = 5;
  private static RETRY_DELAYS = [
    1 * 60 * 1000, // 1 MIN
    5 * 60 * 1000, // 5 MIN
    15 * 60 * 1000, // 15 MIN
    60 * 60 * 1000, // 1 HR
    24 * 60 * 60 * 1000, // 24 HRS
  ];

  public static readonly EVENTS = {
    PAYMENT_INTENT_CREATED: "payment.intent.created",
    PAYMENT_SUCCEEDED: "payment.succeeded",
    PAYMENT_FAILED: "payment.failed",
    PAYMENT_DISPUTED: "payment.disputed",
    REFUND_CREATED: "refund.created",
    REFUND_SUCCEEDED: "refund.succeeded",
    REFUND_FAILED: "refund.failed",
  };

  static async sendWebhook(event: WebhookEvent): Promise<void> {
    try {
      if (!this.shardRouter) throw new Error("ShardRouter not initialized");

      // find merchant across all shards
      const merchant = await this.shardRouter.executeGlobal(async (db) => {
        return db.merchant.findUnique({
          where: { id: event.merchantId },
          select: {
            userId: true,
            webhookUrl: true,
            webhookSecret: true,
            webhookEvents: true,
            webhookVerified: true,
          },
        });
      });

      if (!merchant || !merchant.userId) {
        Logger.debug("Merchant not found", { merchantId: event.merchantId });
        return;
      }

      if (!merchant.webhookVerified) {
        Logger.warn("Webhook URL not verified, skipping delivery");
        return;
      }

      if (!merchant.webhookUrl) {
        Logger.debug("No webhook URL configured", {
          merchantId: event.merchantId,
        });
        return;
      }

      // create webhook record on the correct shard
      const webhook = await this.shardRouter.executeScoped(
        merchant.userId,
        async (db) => {
          return db.webhook.create({
            data: {
              merchantId: event.merchantId,
              transactionId: event.transactionId,
              event: event.event,
              payload: event.data,
              status: WebhookStatus.PENDING,
              attempts: 0,
            },
          });
        }
      );

      Logger.info("Webhook record created", {
        webhookId: webhook.id,
        merchantId: event.merchantId,
        event: event.event,
      });

      // send immediately
      await this.deliverWebhook(
        webhook.id,
        event.merchantId,
        merchant.userId,
        merchant.webhookUrl,
        merchant.webhookSecret!
      );
    } catch (error: any) {
      Logger.error("Failed to create/send webhook", {
        merchantId: event.merchantId,
        event: event.event,
        error: error.message,
        stack: error.stack,
      });
    }
  }

  private static async deliverWebhook(
    webhookId: string,
    merchantId: string,
    userId: string,
    url: string,
    encryptedSecret: string
  ): Promise<void> {
    if (!this.shardRouter) {
      throw new Error("ShardRouter not initialized");
    }

    const webhook = await this.shardRouter.executeScoped(userId, async (db) => {
      return db.webhook.findUnique({
        where: { id: webhookId },
      });
    });

    // checks for the webhook if it exists or found
    if (!webhook) {
      Logger.error("Webhook not found", { webhookId, merchantId });
      throw new Error("Webhook not found");
    }

    const secret = EncryptionService.decrypt(encryptedSecret);
    const timestamp = Math.floor(Date.now() / 1000);
    const payload =
      webhook.payload !== null && webhook.payload !== undefined
        ? JSON.stringify(webhook.payload)
        : "{}";

    const signature = WebhookSigner.sign(payload, secret, timestamp);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Signature": signature,
          "X-Webhook-Timestamp": timestamp.toString(),
          "X-Webhook-Event": webhook.event,
          "X-Webhook-ID": webhook.id,
        },
        body: payload,
        signal: AbortSignal.timeout(10000),
      });

      const responseBody = await response.text();

      if (response.ok) {
        await this.shardRouter.executeScoped(userId, async (db) => {
          db.webhook.update({
            where: { id: webhookId },
            data: {
              status: WebhookStatus.SUCCEEDED,
              attempts: webhook.attempts + 1,
              lastAttemptAt: new Date(),
              succeededAt: new Date(),
              response: {
                status: response.status,
                body: responseBody,
              },
            },
          });
        });

        Logger.info("Webhook delivered successfully", {
          webhookId,
          merchantId,
          event: webhook.event,
          attempts: webhook.attempts + 1,
        });
      } else {
        throw new Error(`HTTP ${response.status}: ${responseBody}`);
      }
    } catch (error: any) {
      const newAttempts = webhook.attempts + 1;
      const shouldRetry = newAttempts < this.MAX_ATTEMPTS;

      const errMsg =
        error instanceof Error ? error.message : JSON.stringify(error);

      const updateData: WebhookUpdateData = {
        status: shouldRetry ? "RETRYING" : "FAILED",
        attempts: newAttempts,
        lastAttemptAt: new Date(),
        errorMessage: errMsg,
      };

      if (shouldRetry) {
        const retryDelay = this.RETRY_DELAYS;
        const delay =
          retryDelay[newAttempts - 1] || retryDelay[retryDelay.length - 1];

        updateData.nextRetryAt = new Date(Date.now() + delay);
      }

      await this.shardRouter.executeScoped(userId, async (db) => {
        return db.webhook.update({
          where: { id: webhookId },
          data: updateData,
        });
      });

      Logger.warn("Webhook delivery failed", {
        webhookId,
        merchantId,
        event: webhook.event,
        attempts: newAttempts,
        willRetry: shouldRetry,
        error: errMsg,
      });

      if (!shouldRetry) {
        Logger.error("Webhook delivery failed permanently", {
          webhookId,
          merchantId,
          event: webhook.event,
          attempts: newAttempts,
        });
      }
    }
  }

  static async processRetries(): Promise<void> {
    if (!this.shardRouter) {
      throw new Error("ShardRouter not initialized");
    }

    const now = new Date();
    let totalProcessed = 0;

    // fetch all retrying webhooks across shards
    const webhooks = await this.shardRouter.executeGlobal(async (db) => {
      return db.webhook.findMany({
        where: { status: "RETRYING", nextRetryAt: { lte: now } },
        include: {
          merchant: {
            select: { userId: true, webhookUrl: true, webhookSecret: true },
          },
        },
        take: 100,
      });
    });

    if (!webhooks) throw new Error("Webhook not found");
    Logger.info(`Found ${webhooks.length} webhooks to retry`);

    // process each webhook
    for (const webhook of webhooks) {
      if (!webhook.merchant.webhookUrl) continue;

      try {
        await this.deliverWebhook(
          webhook.id,
          webhook.merchantId,
          webhook.merchant.userId,
          webhook.merchant.webhookUrl,
          webhook.merchant.webhookSecret || ""
        );
        totalProcessed++;
      } catch (error: any) {
        Logger.error("Error delivering webhook", {
          webhookId: webhook.id,
          error: error.message,
        });
      }
    }

    Logger.info(
      `Processed ${totalProcessed} webhook retries across all shards`
    );
  }

  static async getWebhookStatus(webhookId: string, userId: string) {
    if (!this.shardRouter) {
      throw new Error("ShardRouter not initialized");
    }

    return await this.shardRouter.executeScoped(userId, async (db) => {
      return db.webhook.findUnique({
        where: { id: webhookId },
      });
    });
  }

  static async getMerchantWebhooks(
    merchantId: string,
    userId: string,
    limit = 50
  ) {
    if (!this.shardRouter) {
      throw new Error("ShardRouter not initialized");
    }

    return await this.shardRouter.executeScoped(userId, async (db) => {
      return db.webhook.findMany({
        where: { merchantId },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
    });
  }

  static async retryWebhook(webhookId: string, userId: string): Promise<void> {
    if (!this.shardRouter) {
      throw new Error("ShardRouter not initialized");
    }

    const webhook = await this.shardRouter.executeScoped(userId, async (db) => {
      return db.webhook.findUnique({
        where: { id: webhookId },
        include: {
          merchant: {
            select: {
              userId: true,
              webhookUrl: true,
              webhookSecret: true,
            },
          },
        },
      });
    });

    if (!webhook) throw new Error("Webhook not found");

    if (webhook.status === WebhookStatus.SUCCEEDED)
      throw new Error("Webhook already succeeded");

    if (!webhook.merchant.webhookUrl)
      throw new Error("No webhook URL configured");

    await this.shardRouter.executeScoped(userId, async (db) => {
      return db.webhook.update({
        where: { id: webhookId },
        data: {
          status: "RETRYING",
          nextRetryAt: new Date(),
        },
      });
    });

    await this.deliverWebhook(
      webhookId,
      webhook.merchantId,
      webhook.merchant.userId,
      webhook.merchant.webhookUrl,
      webhook.merchant.webhookSecret || ""
    );
  }

  static async sendPaymentSucceeded(transactionId: string): Promise<void> {
    if (!this.shardRouter) {
      throw new Error("ShardRouter not initialized");
    }

    try {
      const transaction = await this.shardRouter.executeGlobal(async (db) => {
        return db.transaction.findUnique({
          where: { id: transactionId },
          include: {
            paymentIntent: true,
            merchant: { select: { userId: true } },
          },
        });
      });

      if (!transaction) throw new Error("Transaction not found");

      // optionally include merchantCustomerRef if available
      const paymentIntent = transaction.paymentIntent;

      await this.sendWebhook({
        event: this.EVENTS.PAYMENT_SUCCEEDED,
        merchantId: transaction.merchantId,
        transactionId: transaction.id,
        data: {
          id: transaction.id,
          amount: transaction.amount.toString(),
          currency: transaction.currency,
          status: transaction.status,
          paymentMethod: transaction.paymentMethod,
          // include merchant's own customer reference if provided
          merchantCustomerRef: paymentIntent?.merchantCustomerRef || null,
          // don't expose internal paymentActorId to merchants
          createdAt: transaction.createdAt,
          processedAt: transaction.processedAt,
        },
      });

      Logger.info("Payment succeeded webhook sent", {
        transactionId,
        merchantId: transaction.merchantId,
      });
    } catch (error: any) {
      Logger.error("Failed to send payment succeeded webhook", {
        transactionId,
        error: error.message,
      });
    }
  }

  static async sendPaymentFailed(transactionId: string): Promise<void> {
    if (!this.shardRouter) {
      throw new Error("ShardRouter not initialized");
    }

    try {
      const transaction = await this.shardRouter.executeGlobal(async (db) => {
        return db.transaction.findUnique({
          where: { id: transactionId },
          include: {
            paymentIntent: true,
            merchant: { select: { userId: true } },
          },
        });
      });

      if (!transaction) throw new Error("Transaction not found");

      const paymentIntent = transaction.paymentIntent;

      await this.sendWebhook({
        event: this.EVENTS.PAYMENT_FAILED,
        merchantId: transaction.merchantId,
        transactionId: transaction.id,
        data: {
          id: transaction.id,
          amount: transaction.amount.toString(),
          currency: transaction.currency,
          status: transaction.status,
          failureReason: transaction.failureReason,
          failureCode: transaction.failureCode,
          merchantCustomerRef: paymentIntent?.merchantCustomerRef || null,
          createdAt: transaction.createdAt,
        },
      });

      Logger.info("Payment failed webhook sent", {
        transactionId,
        merchantId: transaction.merchantId,
      });
    } catch (error: any) {
      Logger.error("Failed to send payment failed webhook", {
        transactionId,
        error: error.message,
      });
    }
  }

  static async sendRefundCreated(refundId: string): Promise<void> {
    if (!this.shardRouter) {
      throw new Error("ShardRouter not initialized");
    }

    try {
      const refund = await this.shardRouter.executeGlobal(async (db) => {
        return db.refund.findUnique({
          where: { id: refundId },
          include: {
            transaction: {
              include: { paymentIntent: true },
            },
            merchant: { select: { userId: true } },
          },
        });
      });

      if (!refund) throw new Error("Refund not found");

      await this.sendWebhook({
        event: this.EVENTS.REFUND_CREATED,
        merchantId: refund.merchantId,
        transactionId: refund.transactionId,
        data: {
          id: refund.id,
          transactionId: refund.transactionId,
          amount: refund.amount.toString(),
          reason: refund.reason,
          status: refund.status,
          merchantCustomerRef:
            refund.transaction.paymentIntent?.merchantCustomerRef || null,
          createdAt: refund.createdAt,
        },
      });
    } catch (error: any) {
      Logger.error("Failed to send refund webhook", {
        refundId,
        error: error.message,
      });
    }
  }
}
