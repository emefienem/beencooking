"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailEventConsumer = void 0;
// backend/services/email/src/consumer/email.consumer.ts
const kafkajs_1 = require("kafkajs");
const global_prisma_1 = require("@shared/database/global-prisma");
const logger_1 = require("@shared/logger/logger");
const kafka_config_1 = require("@shared/kafka/kafka.config");
class EmailEventConsumer {
    constructor(shardRouter, emailService) {
        this.shardRouter = shardRouter;
        this.emailService = emailService;
        this.connected = false;
        this.kafka = new kafkajs_1.Kafka({
            clientId: "email-service",
            ...(0, kafka_config_1.getKafkaConfig)(),
            retry: {
                retries: 0,
            },
        });
        const environment = process.env.NODE_ENV === "production" ? "production" : "development";
        this.consumer = this.kafka.consumer({
            groupId: `email-service-${environment}`,
            sessionTimeout: 30000,
            heartbeatInterval: 3000,
        });
    }
    async connect() {
        try {
            await this.consumer.connect();
            this.connected = true;
            logger_1.Logger.info("Email Kafka consumer connected");
            return true;
        }
        catch (error) {
            this.connected = false;
            logger_1.Logger.warn("Kafka not available", { error });
            return false;
        }
    }
    async disconnect() {
        if (this.connected) {
            await this.consumer.disconnect();
            this.connected = false;
        }
    }
    async subscribeToEvents() {
        if (!this.connected) {
            logger_1.Logger.warn("Kafka not connected - cannot subscribe to events");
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
            logger_1.Logger.info("Email consumer subscribed to Kafka topic", {
                topic,
            });
        }
        logger_1.Logger.info("Starting Email Kafka consumer");
        this.consumer
            .run({
            eachMessage: this.handleMessage.bind(this),
        })
            .catch((error) => {
            logger_1.Logger.error("Email Kafka consumer crashed", {
                error: error.message,
                stack: error.stack,
            });
        });
    }
    async handleMessage(payload) {
        const { topic, partition, message } = payload;
        try {
            const raw = message.value?.toString();
            if (!raw)
                throw new Error("Kafka message has no value");
            const event = JSON.parse(raw);
            logger_1.Logger.info("Email consumer received event", {
                topic,
                partition,
                offset: message.offset,
                eventType: event.type,
                eventId: event.id,
            });
            await this.routeEvent(event);
            logger_1.Logger.info("Email event processed successfully", {
                topic,
                partition,
                offset: message.offset,
                eventType: event.type,
                eventId: event.id,
            });
        }
        catch (error) {
            logger_1.Logger.error("Error processing event for email", {
                error: error.message,
                stack: error.stack,
                topic,
                partition,
                offset: message.offset,
            });
            throw error;
        }
    }
    async routeEvent(event) {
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
    async resolveMerchantContact(merchantId) {
        const merchant = await this.shardRouter.executeGlobal((db) => db.merchant.findUnique({
            where: { id: merchantId },
            select: { userId: true, businessName: true },
        }));
        if (!merchant) {
            logger_1.Logger.warn("Email consumer: merchant not found", { merchantId });
            return null;
        }
        const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: { id: merchant.userId },
            select: { email: true },
        });
        if (!globalUser) {
            logger_1.Logger.warn("Email consumer: merchant's user record not found", {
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
    async handleSignUp(data) {
        await this.emailService.sendSignUpConfirmationEmail({
            userId: data.userId,
            email: data.email,
        });
    }
    async handleUserLogin(data) {
        await this.emailService.sendLoginAlert({
            userId: data.userId,
            email: data.email,
            timestamp: data.timestamp,
            ipAddress: data.ipAddress,
            location: data.location,
            device: data.device,
        });
    }
    async handlePasswordResetRequested(data) {
        await this.emailService.sendPasswordResetEmail({
            userId: data.userId,
            email: data.email,
            resetToken: data.resetToken,
            expiresInMinutes: data.expiresInMinutes,
        });
    }
    async handlePasswordChanged(data) {
        await this.emailService.sendPasswordChangedEmail({
            userId: data.userId,
            email: data.email,
            timestamp: data.timestamp,
        });
    }
    async handleTwoFactorToggled(data) {
        await this.emailService.sendTwoFactorToggledEmail({
            userId: data.userId,
            email: data.email,
            enabled: data.enabled,
            timestamp: data.timestamp,
        });
    }
    async handlePaymentSucceeded(data) {
        const contact = await this.resolveMerchantContact(data.merchantId);
        if (!contact)
            return;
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
    async handlePaymentFailed(data) {
        const contact = await this.resolveMerchantContact(data.merchantId);
        if (!contact)
            return;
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
    async handleRefundCreated(data) {
        const contact = await this.resolveMerchantContact(data.merchantId);
        if (!contact)
            return;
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
    async handleDisputeCreated(data) {
        const contact = await this.resolveMerchantContact(data.merchantId);
        if (!contact)
            return;
        const dashboardUrl = process.env.DASHBOARD_URL ?? "https://app.ebinum.com/dashboard";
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
    async handleDisputeResolved(data) {
        const contact = await this.resolveMerchantContact(data.merchantId);
        if (!contact)
            return;
        // publishDisputeResolved doesn't carry `amount` — look it up rather
        // than send an email with a blank/wrong figure
        const dispute = await this.shardRouter.executeScoped(contact.merchantUserId, (db) => db.dispute.findUnique({
            where: { id: data.disputeId },
            select: { amount: true, environment: true },
        }));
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
    async handleSupportTicketCreated(data) {
        const user = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: {
                id: data.userId,
            },
            select: {
                email: true,
            },
        });
        if (!user) {
            logger_1.Logger.warn("Support ticket user not found", {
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
exports.EmailEventConsumer = EmailEventConsumer;
