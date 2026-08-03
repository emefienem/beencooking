"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookService = void 0;
// backend/services/webhook/src/service/webhook.service.ts
const logger_1 = require("@shared/logger/logger");
const encryption_service_1 = require("@shared/utils/encryption.service");
const webhook_signer_1 = require("./webhook.signer");
const prisma_1 = require("@shared/generated/prisma");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const payment_event_service_1 = require("@shared/domain/payments/payment.event.service");
class WebhookService {
    constructor(shardRouter, redis) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        // static initialize(shardRouter: ShardRouter, redis?: RedisClient) {
        //   this.shardRouter = shardRouter;
        //   if (redis) {
        //     this.redis = redis;
        //   }
        //   Logger.info("WebhookService initialized with ShardRouter");
        // }
        this.MAX_ATTEMPTS = 5;
        this.RETRY_DELAYS = [
            1 * 60 * 1000, // 1 MIN
            5 * 60 * 1000, // 5 MIN
            15 * 60 * 1000, // 15 MIN
            60 * 60 * 1000, // 1 HR
            24 * 60 * 60 * 1000, // 24 HRS
        ];
        this.EVENTS = {
            PAYMENT_INTENT_CREATED: "payment.intent.created",
            PAYMENT_SUCCEEDED: "payment.succeeded",
            PAYMENT_FAILED: "payment.failed",
            PAYMENT_CANCELLED: "payment.cancelled",
            DISPUTED_OPEN: "dispute.opened",
            DISPUTED_WON: "dispute.won",
            DISPUTED_LOST: "dispute.lost",
            REFUND_CREATED: "payment.refunded",
        };
        this.eventService = new payment_event_service_1.PaymentEventService(shardRouter);
    }
    async sendWebhook(event, environment) {
        try {
            if (this.redis) {
                const webhooksEnabled = await system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
                if (!webhooksEnabled) {
                    logger_1.Logger.info("Webhook skipped: Webhooks disabled system-wide", {
                        merchantId: event.merchantId,
                        event: event.event,
                        environment,
                    });
                    logger_1.AuditLogger.audit("webhook.skipped", {
                        actor: "system",
                        actorType: "SYSTEM",
                        reason: "SYSTEM_FLAG_DISABLED",
                        merchantId: event.merchantId,
                        event: event.event,
                        environment,
                    });
                    return;
                }
            }
            if (!this.shardRouter)
                throw new Error("ShardRouter not initialized");
            // find merchant across all shards
            const merchant = await this.shardRouter.executeGlobal(async (db) => {
                return db.merchant.findUnique({
                    where: { id: event.merchantId },
                    select: {
                        userId: true,
                        webhookEvents: true,
                        webhookUrlTest: true,
                        webhookUrlLive: true,
                        webhookSecretTest: true,
                        webhookSecretLive: true,
                        webhookVerifiedTest: true,
                        webhookVerifiedLive: true,
                    },
                });
            });
            if (!merchant) {
                logger_1.Logger.debug("Merchant not found", { merchantId: event.merchantId });
                return;
            }
            const isLive = environment === prisma_1.Environment.LIVE;
            const url = isLive ? merchant.webhookUrlLive : merchant.webhookUrlTest;
            const secret = isLive
                ? merchant.webhookSecretLive
                : merchant.webhookSecretTest;
            const verified = isLive
                ? merchant.webhookVerifiedLive
                : merchant.webhookVerifiedTest;
            if (!merchant.webhookEvents?.includes(event.event) ||
                !url ||
                !secret ||
                !verified) {
                logger_1.Logger.debug("Webhook skipped (not configured)", {
                    reason: !merchant.webhookEvents?.includes(event.event)
                        ? "EVENT_NOT_SUBSCRIBED"
                        : !url
                            ? "URL_MISSING"
                            : !secret
                                ? "SECRET_MISSING"
                                : !verified
                                    ? "NOT_VERIFIED"
                                    : "UNKNOWN",
                    merchantId: event.merchantId,
                    environment,
                });
                return;
            }
            const webhook = await this.shardRouter.executeScoped(merchant.userId, async (db) => {
                return db.webhook.create({
                    data: {
                        merchantId: event.merchantId,
                        transactionId: event.transactionId,
                        event: event.event,
                        environment,
                        payload: {
                            ...event.data,
                            livemode: environment === "LIVE",
                        },
                        status: prisma_1.WebhookStatus.PENDING,
                        attempts: 0,
                    },
                });
            });
            logger_1.AuditLogger.audit("webhook.created", {
                actor: "system",
                actorType: "SYSTEM",
                webhookId: webhook.id,
                merchantId: event.merchantId,
                event: event.event,
                environment,
            });
            logger_1.Logger.info("Webhook record created and queued for delivery", {
                webhookId: webhook.id,
                merchantId: event.merchantId,
                environment,
                event: event.event,
            });
            this.eventService
                .record(merchant.userId, {
                transactionId: event.transactionId,
                merchantId: event.merchantId,
                type: prisma_1.PaymentEventType.MERCHANT_WEBHOOK_QUEUED,
                source: prisma_1.PaymentEventSource.SYSTEM,
                status: event.event,
                metadata: { webhookId: webhook.id },
            })
                .catch(() => { });
            // send immediately
            await this.deliverWebhook(webhook.id, merchant.userId);
        }
        catch (error) {
            logger_1.Logger.error("Failed to create/send webhook", {
                merchantId: event.merchantId,
                event: event.event,
                error: error.message,
                stack: error.stack,
            });
        }
    }
    async deliverWebhook(webhookId, userId) {
        if (this.redis) {
            const webhooksEnabled = system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
            if (!webhooksEnabled) {
                logger_1.Logger.info("Webhook delivery skipped: Webhooks disabled", {
                    webhookId,
                });
                // mark webhook as failed due to system flag
                await this.shardRouter.executeScoped(userId, async (db) => {
                    await db.webhook.update({
                        where: { id: webhookId },
                        data: {
                            status: prisma_1.WebhookStatus.FAILED,
                            errorMessage: "Webhook delivery disabled system-wide",
                            lastAttemptAt: new Date(),
                        },
                    });
                });
                return;
            }
        }
        if (!this.shardRouter)
            throw new Error("ShardRouter not initialized");
        const webhook = await this.shardRouter.executeScoped(userId, async (db) => {
            return db.webhook.findUnique({
                where: { id: webhookId },
                include: {
                    merchant: {
                        select: {
                            webhookUrlTest: true,
                            webhookUrlLive: true,
                            webhookSecretTest: true,
                            webhookSecretLive: true,
                        },
                    },
                },
            });
        });
        // checks for the webhook if it exists or found
        if (!webhook)
            throw new Error("Webhook not found");
        const isLive = webhook.environment === "LIVE";
        const url = isLive
            ? webhook.merchant.webhookUrlLive
            : webhook.merchant.webhookUrlTest;
        const encryptedSecret = isLive
            ? webhook.merchant.webhookSecretLive
            : webhook.merchant.webhookSecretTest;
        if (!url || !encryptedSecret)
            throw new Error("Webhook URL or secret missing for environment");
        const secret = encryption_service_1.EncryptionService.decrypt(encryptedSecret);
        const timestamp = Math.floor(Date.now() / 1000);
        const payload = webhook.payload !== null && webhook.payload !== undefined
            ? JSON.stringify(webhook.payload)
            : "{}";
        const signature = webhook_signer_1.WebhookSigner.sign(payload, secret, timestamp);
        logger_1.Logger.debug("Delivering webhook", {
            webhookId,
            environment: webhook.environment,
            url,
            hasSecret: !!encryptedSecret,
        });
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
                    return db.webhook.update({
                        where: { id: webhookId },
                        data: {
                            status: prisma_1.WebhookStatus.SUCCEEDED,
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
                logger_1.Logger.info("Webhook delivered successfully", {
                    webhookId,
                    environment: webhook.environment,
                    event: webhook.event,
                    attempts: webhook.attempts + 1,
                });
                logger_1.AuditLogger.audit("webhook.delivered", {
                    actor: "system",
                    actorType: "SYSTEM",
                    webhookId,
                    merchantId: webhook.merchantId,
                    event: webhook.event,
                    attempts: webhook.attempts + 1,
                    environment: webhook.environment,
                });
                this.eventService
                    .record(userId, {
                    transactionId: webhook.transactionId ?? undefined,
                    merchantId: webhook.merchantId,
                    type: prisma_1.PaymentEventType.MERCHANT_WEBHOOK_DELIVERED,
                    source: prisma_1.PaymentEventSource.SYSTEM,
                    status: String(response.status),
                    metadata: {
                        webhookId,
                        event: webhook.event,
                        attempts: webhook.attempts + 1,
                    },
                })
                    .catch(() => { });
            }
            else {
                throw new Error(`HTTP ${response.status}: ${responseBody}`);
            }
        }
        catch (error) {
            const newAttempts = webhook.attempts + 1;
            const shouldRetry = newAttempts < this.MAX_ATTEMPTS;
            const errMsg = error instanceof Error ? error.message : JSON.stringify(error);
            const updateData = {
                status: shouldRetry ? prisma_1.WebhookStatus.RETRYING : prisma_1.WebhookStatus.FAILED,
                attempts: newAttempts,
                lastAttemptAt: new Date(),
                errorMessage: errMsg,
            };
            if (shouldRetry) {
                const retryDelay = this.RETRY_DELAYS;
                const delay = retryDelay[newAttempts - 1] || retryDelay[retryDelay.length - 1];
                updateData.nextRetryAt = new Date(Date.now() + delay);
            }
            await this.shardRouter.executeScoped(userId, async (db) => {
                return db.webhook.update({
                    where: { id: webhookId },
                    data: updateData,
                });
            });
            logger_1.Logger.warn(shouldRetry
                ? "Webhook delivery failed, will retry"
                : "Webhook delivery failed permanently", {
                webhookId,
                environment: webhook.environment,
                event: webhook.event,
                attempts: newAttempts,
                nextRetryAt: updateData.nextRetryAt,
                error: errMsg,
            });
            if (!shouldRetry) {
                this.eventService
                    .record(userId, {
                    transactionId: webhook.transactionId ?? undefined,
                    merchantId: webhook.merchantId,
                    type: prisma_1.PaymentEventType.MERCHANT_WEBHOOK_FAILED,
                    source: prisma_1.PaymentEventSource.SYSTEM,
                    status: "FAILED",
                    metadata: {
                        webhookId,
                        event: webhook.event,
                        attempts: newAttempts,
                        error: errMsg,
                    },
                })
                    .catch(() => { });
            }
        }
    }
    async processRetries() {
        if (this.redis) {
            const webhooksEnabled = system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
            if (!webhooksEnabled) {
                logger_1.Logger.info("Webhook retry processing skipped: Webhooks disabled");
                return;
            }
        }
        if (!this.shardRouter)
            throw new Error("ShardRouter not initialized");
        const now = new Date();
        let totalProcessed = 0;
        // read globally
        const webhooks = await this.shardRouter.executeGlobal((db) => db.webhook.findMany({
            where: {
                status: prisma_1.WebhookStatus.RETRYING,
                nextRetryAt: { lte: now },
            },
            include: {
                merchant: {
                    select: {
                        userId: true,
                        webhookUrlTest: true,
                        webhookUrlLive: true,
                        webhookSecretTest: true,
                        webhookSecretLive: true,
                        webhookVerifiedTest: true,
                        webhookVerifiedLive: true,
                    },
                },
            },
            take: 100,
        }));
        if (!webhooks)
            throw new Error("Failed to fetch webhooks for retry");
        logger_1.Logger.info(`Found ${webhooks.length} webhooks to retry`);
        for (const webhook of webhooks) {
            const isLive = webhook.environment === prisma_1.Environment.LIVE;
            const url = isLive
                ? webhook.merchant.webhookUrlLive
                : webhook.merchant.webhookUrlTest;
            const secret = isLive
                ? webhook.merchant.webhookSecretLive
                : webhook.merchant.webhookSecretTest;
            const verified = isLive
                ? webhook.merchant.webhookVerifiedLive
                : webhook.merchant.webhookVerifiedTest;
            // re-evaluate invariant BEFORE retry
            if (!url || !secret || !verified) {
                await this.shardRouter.executeScoped(webhook.merchant.userId, (db) => db.webhook.update({
                    where: { id: webhook.id },
                    data: {
                        status: prisma_1.WebhookStatus.FAILED,
                        errorMessage: "Webhook no longer deliverable for environment",
                        nextRetryAt: null,
                    },
                }));
                continue;
            }
            // deliver using scoped write (correct)
            try {
                await this.deliverWebhook(webhook.id, webhook.merchant.userId);
                totalProcessed++;
            }
            catch (error) {
                logger_1.Logger.error("Error delivering webhook retry", {
                    webhookId: webhook.id,
                    error: error.message,
                });
            }
        }
        logger_1.Logger.info(`Processed ${totalProcessed} webhook retries across all shards`);
    }
    async getWebhookStatus(webhookId, userId) {
        if (!this.shardRouter) {
            throw new Error("ShardRouter not initialized");
        }
        return await this.shardRouter.executeScoped(userId, async (db) => {
            return db.webhook.findUnique({
                where: { id: webhookId },
            });
        });
    }
    async getMerchantWebhooks(merchantId, userId, limit = 50) {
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
    async retryWebhook(webhookId, userId) {
        await this.shardRouter.executeScoped(userId, async (db) => {
            await db.webhook.update({
                where: { id: webhookId },
                data: {
                    status: prisma_1.WebhookStatus.RETRYING,
                    nextRetryAt: new Date(),
                },
            });
        });
        const webhook = await this.getWebhookStatus(webhookId, userId);
        if (!webhook)
            throw new Error("Webhook not found");
        logger_1.AuditLogger.audit("webhook.retry.triggered", {
            actor: userId,
            actorType: "USER",
            webhookId,
            merchantId: webhook.merchantId,
        });
        await this.deliverWebhook(webhook.id, userId);
    }
    async sendPaymentSucceeded(transactionId, environment) {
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
            if (!transaction)
                throw new Error("Transaction not found");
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
            }, environment);
            logger_1.Logger.info("Payment succeeded webhook sent", {
                transactionId,
                merchantId: transaction.merchantId,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to send payment succeeded webhook", {
                transactionId,
                error: error.message,
            });
        }
    }
    async sendPaymentFailed(transactionId, environment) {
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
            if (!transaction)
                throw new Error("Transaction not found");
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
                    failureReason: "Payment cancelled",
                    failureCode: transaction.failureCode,
                    merchantCustomerRef: paymentIntent?.merchantCustomerRef || null,
                    createdAt: transaction.createdAt,
                },
            }, environment);
            logger_1.Logger.info("Payment failed webhook sent", {
                transactionId,
                merchantId: transaction.merchantId,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to send payment failed webhook", {
                transactionId,
                error: error.message,
            });
        }
    }
    async sendRefundCreated(refundId, environment) {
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
            if (!refund)
                throw new Error("Refund not found");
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
                    merchantCustomerRef: refund.transaction.paymentIntent?.merchantCustomerRef || null,
                    createdAt: refund.createdAt,
                },
            }, environment);
        }
        catch (error) {
            logger_1.Logger.error("Failed to send refund webhook", {
                refundId,
                error: error.message,
            });
        }
    }
    async handleInboundWebhook({ headers, body, rawBody, }) {
        const signature = headers["x-webhook-signature"];
        const timestamp = Number(headers["x-webhook-timestamp"]);
        if (!signature || !timestamp)
            throw new Error("Missing webhook headers");
        const ts = Number(timestamp);
        const now = Math.floor(Date.now() / 1000);
        if (Math.abs(now - ts) > 300)
            throw new Error("Webhook timestamp expired");
        // const payload = JSON.stringify(body);
        const payload = rawBody ? rawBody.toString("utf8") : JSON.stringify(body);
        // const event = body;
        if (!body.id || !body.event)
            throw new Error("Invalid webhook payload");
        // Efficient merchant lookup using indexed secret
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findFirst({
                where: {
                    OR: [
                        { webhookSecretTest: { not: null } },
                        { webhookSecretLive: { not: null } },
                    ],
                },
                select: {
                    id: true,
                    userId: true,
                    webhookSecretTest: true,
                    webhookSecretLive: true,
                },
            });
            if (!merchant)
                return null;
            const testSecret = merchant.webhookSecretTest
                ? encryption_service_1.EncryptionService.decrypt(merchant.webhookSecretTest)
                : null;
            const liveSecret = merchant.webhookSecretLive
                ? encryption_service_1.EncryptionService.decrypt(merchant.webhookSecretLive)
                : null;
            if (testSecret &&
                webhook_signer_1.WebhookSigner.verify(payload, ts, signature, testSecret))
                return { merchant, environment: "TEST" };
            if (liveSecret &&
                webhook_signer_1.WebhookSigner.verify(payload, ts, signature, liveSecret))
                return { merchant, environment: "LIVE" };
            return null;
        });
        if (!result)
            throw new Error("Invalid webhook signature");
        const { merchant, environment } = result;
        // idempotency check
        const exists = await this.shardRouter.executeScoped(merchant.userId, async (db) => db.webhook.findFirst({
            where: {
                merchantId: merchant.id,
                event: body.event,
                payload: { path: ["id"], equals: body.id },
            },
        }));
        if (exists)
            return;
        // persist inbound webhook
        await this.shardRouter.executeScoped(merchant.userId, async (db) => db.webhook.create({
            data: {
                merchantId: merchant.id,
                event: body.event,
                environment,
                payload: body,
                status: prisma_1.WebhookStatus.SUCCEEDED,
                attempts: 1,
                succeededAt: new Date(),
            },
        }));
        // Dispatch internal handlers
        // await WebhookService.dispatchInternal?.(event, merchant.id, environment);
        logger_1.Logger.info("Webhook received", {
            merchantId: merchant.id,
            environment,
            event: body.event,
        });
    }
}
exports.WebhookService = WebhookService;
