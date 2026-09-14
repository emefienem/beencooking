// backend/services/email/src/consumer/email.consumer.ts
import { Kafka, Consumer, EachMessagePayload } from "kafkajs";
import { ShardRouter } from "@shared/database/shard-router";
import { GlobalPrisma } from "@shared/database/global-prisma";
import { Logger } from "@shared/logger/logger";
import { EmailService } from "../service/email.service";
import { getKafkaConfig } from "@shared/kafka/kafka.config";

export class EmailEventConsumer {
  private kafka: Kafka;
  private consumer: Consumer;
  private connected = false;

  constructor(
    private shardRouter: ShardRouter,
    private emailService: EmailService,
  ) {
    this.kafka = new Kafka({
      clientId: "email-service",
      ...getKafkaConfig(),
      retry: {
        retries: 0,
      },
    });

    const environment =
      process.env.NODE_ENV === "production" ? "production" : "development";

    this.consumer = this.kafka.consumer({
      groupId: `email-service-${environment}`,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
  }

  async connect(): Promise<boolean> {
    try {
      await this.consumer.connect();
      this.connected = true;
      Logger.info("Email Kafka consumer connected");
      return true;
    } catch (error) {
      this.connected = false;
      Logger.warn("Kafka not available", { error });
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
      "auth.events",
      "payments.events",
      "refunds.events",
      "disputes.events",
    ];

    for (const topic of topics) {
      await this.consumer.subscribe({
        topic,
        fromBeginning: false,
      });

      Logger.info("Email consumer subscribed to Kafka topic", {
        topic,
      });
    }

    Logger.info("Starting Email Kafka consumer");

    this.consumer
      .run({
        eachMessage: this.handleMessage.bind(this),
      })
      .catch((error) => {
        Logger.error("Email Kafka consumer crashed", {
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

      Logger.info("Email consumer received event", {
        topic,
        partition,
        offset: message.offset,
        eventType: event.type,
        eventId: event.id,
      });

      await this.routeEvent(event);

      Logger.info("Email event processed successfully", {
        topic,
        partition,
        offset: message.offset,
        eventType: event.type,
        eventId: event.id,
      });
    } catch (error: any) {
      Logger.error("Error processing event for email", {
        error: error.message,
        stack: error.stack,
        topic,
        partition,
        offset: message.offset,
      });

      throw error;
    }
  }

  private async routeEvent(event: any): Promise<void> {
    const { type, data } = event;

    switch (type) {
      case "payment.succeeded":
        await this.handlePaymentSucceeded(data);
        break;
      case "payment.failed":
        await this.handlePaymentFailed(data);
        break;
      case "payment.refund.created":
        await this.handleRefundCreated(data);
        break;
      case "dispute.created":
        await this.handleDisputeCreated(data);
        break;
      case "dispute.resolved":
        await this.handleDisputeResolved(data);
        break;
      case "user.signup":
        await this.handleSignUp(data);
        break;
      case "user.login":
        await this.handleUserLogin(data);
        break;
      case "password.reset.requested":
        await this.handlePasswordResetRequested(data);
        break;
      case "password.changed":
        await this.handlePasswordChanged(data);
        break;
      case "2fa.toggled":
        await this.handleTwoFactorToggled(data);
      case "support.ticket.created":
        await this.handleSupportTicketCreated(data);
        break;
      default:
        break;
    }
  }

  private async resolveMerchantContact(merchantId: string): Promise<{
    merchantUserId: string;
    email: string;
    businessName: string;
  } | null> {
    const merchant = await this.shardRouter.executeGlobal((db) =>
      db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true, businessName: true },
      }),
    );
    if (!merchant) {
      Logger.warn("Email consumer: merchant not found", { merchantId });
      return null;
    }

    const globalUser = await GlobalPrisma.globalUser.findUnique({
      where: { id: merchant.userId },
      select: { email: true },
    });
    if (!globalUser) {
      Logger.warn("Email consumer: merchant's user record not found", {
        merchantId,
        userId: merchant.userId,
      });
      return null;
    }

    return {
      merchantUserId: merchant.userId,
      email: globalUser.email,
      businessName: merchant.businessName,
    };
  }

  private async handleSignUp(data: any): Promise<void> {
    await this.emailService.sendSignUpConfirmationEmail({
      userId: data.userId,
      email: data.email,
    });
  }

  private async handleUserLogin(data: any): Promise<void> {
    await this.emailService.sendLoginAlert({
      userId: data.userId,
      email: data.email,
      timestamp: data.timestamp,
      ipAddress: data.ipAddress,
      location: data.location,
      device: data.device,
    });
  }

  private async handlePasswordResetRequested(data: any): Promise<void> {
    await this.emailService.sendPasswordResetEmail({
      userId: data.userId,
      email: data.email,
      resetToken: data.resetToken,
      expiresInMinutes: data.expiresInMinutes,
    });
  }

  private async handlePasswordChanged(data: any): Promise<void> {
    await this.emailService.sendPasswordChangedEmail({
      userId: data.userId,
      email: data.email,
      timestamp: data.timestamp,
    });
  }

  private async handleTwoFactorToggled(data: any): Promise<void> {
    await this.emailService.sendTwoFactorToggledEmail({
      userId: data.userId,
      email: data.email,
      enabled: data.enabled,
      timestamp: data.timestamp,
    });
  }

  private async handlePaymentSucceeded(data: any): Promise<void> {
    const contact = await this.resolveMerchantContact(data.merchantId);
    if (!contact) return;

    await this.emailService.sendPaymentSucceededMerchantEmail({
      merchantUserId: contact.merchantUserId,
      merchantId: data.merchantId,
      merchantEmail: contact.email,
      merchantBusinessName: contact.businessName,
      amount: data.amount,
      netAmount: data.amount,
      currency: data.currency,
      transactionId: data.transactionId,
      paymentMethod: data.paymentMethod,
      environment: data.environment,
    });

    // customer receipt — no-ops cleanly until customerEmail exists upstream
    await this.emailService.sendPaymentReceiptCustomerEmail({
      merchantUserId: contact.merchantUserId,
      merchantId: data.merchantId,
      customerEmail: data.customerEmail ?? null,
      merchantBusinessName: contact.businessName,
      amount: data.amount,
      currency: data.currency,
      transactionId: data.transactionId,
    });
  }

  private async handlePaymentFailed(data: any): Promise<void> {
    const contact = await this.resolveMerchantContact(data.merchantId);
    if (!contact) return;

    await this.emailService.sendPaymentFailedMerchantEmail({
      merchantUserId: contact.merchantUserId,
      merchantId: data.merchantId,
      merchantEmail: contact.email,
      merchantBusinessName: contact.businessName,
      amount: data.amount,
      currency: data.currency,
      transactionId: data.transactionId ?? data.paymentIntentId,
      failureReason: data.reason ?? "Payment failed",
    });
  }

  private async handleRefundCreated(data: any): Promise<void> {
    const contact = await this.resolveMerchantContact(data.merchantId);
    if (!contact) return;

    await this.emailService.sendRefundIssuedMerchantEmail({
      merchantUserId: contact.merchantUserId,
      merchantId: data.merchantId,
      merchantEmail: contact.email,
      merchantBusinessName: contact.businessName,
      amount: data.amount,
      currency: data.currency,
      transactionId: data.transactionId,
      refundId: data.refundId,
      reason: data.reason,
    });
  }

  private async handleDisputeCreated(data: any): Promise<void> {
    const contact = await this.resolveMerchantContact(data.merchantId);
    if (!contact) return;

    const dashboardUrl =
      process.env.DASHBOARD_URL ?? "https://app.ebinum.com/dashboard";

    await this.emailService.sendDisputeOpenedEmail({
      merchantUserId: contact.merchantUserId,
      merchantId: data.merchantId,
      merchantEmail: contact.email,
      merchantBusinessName: contact.businessName,
      amount: data.amount,
      currency: data.currency,
      transactionId: data.transactionId,
      disputeId: data.disputeId,
      reason: data.reason,
      dashboardUrl: `${dashboardUrl}/disputes/${data.disputeId}`,
    });
  }

  private async handleDisputeResolved(data: any): Promise<void> {
    const contact = await this.resolveMerchantContact(data.merchantId);
    if (!contact) return;

    // publishDisputeResolved doesn't carry `amount` — look it up rather
    // than send an email with a blank/wrong figure
    const dispute = await this.shardRouter.executeScoped(
      contact.merchantUserId,
      (db) =>
        db.dispute.findUnique({
          where: { id: data.disputeId },
          select: { amount: true, environment: true },
        }),
    );

    await this.emailService.sendDisputeResolvedEmail({
      merchantUserId: contact.merchantUserId,
      merchantId: data.merchantId,
      merchantEmail: contact.email,
      merchantBusinessName: contact.businessName,
      outcome: data.outcome,
      amount: dispute ? Number(dispute.amount) : 0,
      //   currency: dispute?.currency ?? "EUR",
      transactionId: data.transactionId,
      disputeId: data.disputeId,
    });
  }

  private async handleSupportTicketCreated(data: any): Promise<void> {
    const user = await GlobalPrisma.globalUser.findUnique({
      where: {
        id: data.userId,
      },
      select: {
        email: true,
      },
    });

    if (!user) {
      Logger.warn("Support ticket user not found", {
        ticketId: data.ticketId,
        userId: data.userId,
      });

      return;
    }

    await this.emailService.sendSupportTicketCreatedEmail({
      userId: data.userId,
      email: user.email,
      ticketId: data.ticketId,
      category: data.category,
      subject: data.subject,
      message: data.message,
    });
  }
}
