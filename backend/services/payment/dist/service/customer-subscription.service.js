"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomerSubscriptionService = void 0;
const cache_service_1 = require("@shared/database/cache-service");
const payment_actor_service_1 = require("./payment.actor.service");
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
class CustomerSubscriptionService {
    constructor(shardRouter, redis, paymentService) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.paymentService = paymentService;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
        this.actorService = new payment_actor_service_1.PaymentActorService(shardRouter, redis);
    }
    async resolveMerchantUserId(merchantId) {
        const merchantUserId = await this.cacheService.getMerchantUserId(merchantId);
        if (!merchantUserId)
            throw new Error(`Merchant not found: ${merchantId}`);
        return merchantUserId;
    }
    // ================= SUBSCRIBE =================
    async subscribeToPlan(input) {
        const { planId, merchantUserId, paymentMethod, paymentDetails, environment, } = input;
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const plan = await db.subscriptionPlan.findFirst({
                where: {
                    id: planId,
                    environment,
                },
            });
            if (!plan)
                throw new Error("Plan not found");
            if (plan.status !== prisma_1.SubscriptionPlanStatus.ACTIVE)
                throw new Error("Plan is not active");
            if (environment === prisma_1.Environment.LIVE &&
                paymentMethod === prisma_1.PaymentMethod.CARD &&
                !paymentDetails.stripePaymentMethodId) {
                throw new Error("stripePaymentMethodId is required for live card subscriptions");
            }
            let paymentActorId = input.paymentActorId;
            if (!paymentActorId) {
                const actor = await this.actorService.findOrCreatePaymentActor({
                    deviceFingerprint: input.deviceFingerprint,
                    ipAddress: input.ipAddress,
                    bankAccountNumber: paymentDetails.bankAccountHash,
                    senderName: input.customerRef,
                    userAgent: input.userAgent,
                }, merchantUserId);
                paymentActorId = actor.id;
            }
            const now = new Date();
            const startDate = input.startDate || now;
            const trialEndDate = plan.trialPeriodDays
                ? new Date(startDate.getTime() + plan.trialPeriodDays * 24 * 60 * 60 * 1000)
                : null;
            const subscription = await db.customerSubscription.create({
                data: {
                    planId: plan.id,
                    merchantId: plan.merchantId,
                    paymentActorId,
                    customerRef: input.customerRef,
                    amount: plan.amount,
                    currency: plan.currency,
                    interval: plan.interval,
                    environment,
                    status: plan.trialPeriodDays
                        ? prisma_1.SubscriptionStatus.TRIALING
                        : prisma_1.SubscriptionStatus.INCOMPLETE,
                    billingAnchor: startDate,
                    nextBillingDate: trialEndDate || startDate,
                    trialStartDate: plan.trialPeriodDays ? startDate : null,
                    trialEndDate,
                    maxRetries: 3,
                    stripePaymentMethodId: environment === prisma_1.Environment.LIVE
                        ? paymentDetails.stripePaymentMethodId
                        : null,
                    metadata: {
                        planName: plan.name,
                        subscribedAt: now.toISOString(),
                    },
                },
            });
            const invoice = await this.createInvoice(db, {
                merchantId: plan.merchantId,
                subscriptionId: subscription.id,
                amount: Number(plan.amount),
                currency: plan.currency,
                periodStart: now,
                periodEnd: trialEndDate || this.calculateNextBillingDate(now, plan.interval),
                dueDate: now,
                lineItems: [
                    {
                        description: plan.description || plan.name,
                        amount: Number(plan.amount),
                        quantity: 1,
                        isTrial: !!plan.trialPeriodDays,
                    },
                ],
            });
            const paymentIntent = await this.paymentService.createPaymentIntentScoped(db, {
                merchantId: plan.merchantId,
                amount: plan.trialPeriodDays ? 0 : Number(plan.amount),
                currency: plan.currency,
                description: `Initial subscription: ${plan.name}`,
                paymentType: prisma_1.PaymentType.RECURRING,
                subscriptionId: subscription.id,
                isInitialSubscriptionPayment: true,
                ipAddress: input.ipAddress,
                deviceFingerprint: input.deviceFingerprint,
                userAgent: input.userAgent,
                metadata: {
                    planId: plan.id,
                    planName: plan.name,
                    isTrial: !!plan.trialPeriodDays,
                },
            }, environment, merchantUserId);
            await db.subscriptionInvoice.update({
                where: {
                    id: invoice.id,
                },
                data: {
                    paymentIntentId: paymentIntent.id,
                },
            });
            let firstPaymentResult = null;
            if (!plan.trialPeriodDays) {
                firstPaymentResult = await this.processSubscriptionPayment(subscription.id, merchantUserId, invoice.id, paymentIntent.id, environment, paymentMethod, paymentDetails);
            }
            return {
                subscription,
                invoice,
                paymentIntent,
                requiresPayment: !plan.trialPeriodDays,
                firstPaymentResult,
            };
        });
    }
    async createInvoice(db, input) {
        const invoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
        return db.subscriptionInvoice.create({
            data: {
                merchantId: input.merchantId,
                subscriptionId: input.subscriptionId,
                invoiceNumber,
                amount: new library_1.Decimal(input.amount),
                currency: input.currency,
                periodStart: input.periodStart,
                periodEnd: input.periodEnd,
                dueDate: input.dueDate,
                status: prisma_1.InvoiceStatus.PENDING,
                metadata: { lineItems: input.lineItems || [] },
            },
        });
    }
    /** Customer-present charge — used only for the very first payment on a
     *  subscription, where paymentDetails comes fresh from the checkout form. */
    async processSubscriptionPayment(subscriptionId, merchantUserId, invoiceId, paymentIntentId, environment, paymentMethod, paymentDetails) {
        const pathEnvironment = environment === "LIVE" ? "live" : "test";
        try {
            const result = await this.paymentService.processPayment({
                paymentIntentId,
                paymentMethod,
                cardToken: paymentDetails.cardToken,
                cardLast4: paymentDetails.cardLast4,
                cardBrand: paymentDetails.cardBrand,
                stripePaymentMethodId: paymentDetails.stripePaymentMethodId,
            }, pathEnvironment);
            if (result.status === "SUCCEEDED") {
                await this.markInvoicePaid(merchantUserId, invoiceId, paymentIntentId);
                await this.updateSubscriptionAfterPayment(merchantUserId, subscriptionId, true);
            }
            else if (result.status !== "requires_action") {
                await this.handlePaymentFailure(merchantUserId, subscriptionId, invoiceId, result.failureReason || "Payment failed");
            }
            // "requires_action" (3DS pending) is left as-is — the customer needs
            // to complete the challenge, then Stripe's webhook finalizes it and
            // handlePaymentIntentFinalized() below picks up the rest.
            return result;
        }
        catch (error) {
            await this.handlePaymentFailure(merchantUserId, subscriptionId, invoiceId, error.message);
            throw error;
        }
    }
    /** Unattended charge — used for scheduled renewals and retries, against
     *  the stripePaymentMethodId captured at subscribe time. */
    async processSavedPaymentMethod(subscription, merchantUserId, invoiceId, paymentIntentId, pathEnvironment) {
        try {
            let result;
            if (pathEnvironment === "live") {
                if (!subscription.stripePaymentMethodId) {
                    throw new Error("No saved payment method on file for this subscription");
                }
                result = await this.paymentService.processPayment({
                    paymentIntentId,
                    paymentMethod: prisma_1.PaymentMethod.CARD,
                    stripePaymentMethodId: subscription.stripePaymentMethodId,
                    offSession: true,
                }, "live");
            }
            else {
                result = await this.paymentService.processPayment({ paymentIntentId, paymentMethod: prisma_1.PaymentMethod.CARD }, "test");
            }
            if (result.status === "SUCCEEDED") {
                await this.markInvoicePaid(merchantUserId, invoiceId, paymentIntentId);
                await this.updateSubscriptionAfterPayment(merchantUserId, subscription.id, true);
            }
            else if (result.status !== "requires_action") {
                await this.handlePaymentFailure(merchantUserId, subscription.id, invoiceId, result.failureReason || "Renewal payment failed");
            }
            logger_1.Logger.info("Processed saved payment method for subscription", {
                subscriptionId: subscription.id,
                invoiceId,
                paymentIntentId,
                status: result.status,
            });
            return result;
        }
        catch (error) {
            await this.handlePaymentFailure(merchantUserId, subscription.id, invoiceId, error.message);
            logger_1.Logger.error("Failed to charge saved payment method", {
                subscriptionId: subscription.id,
                invoiceId,
                error: error.message,
            });
            return null;
        }
    }
    async markInvoicePaid(merchantUserId, invoiceId, paymentIntentId) {
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            await db.subscriptionInvoice.update({
                where: { id: invoiceId },
                data: {
                    status: prisma_1.InvoiceStatus.PAID,
                    paidAt: new Date(),
                    paymentIntentId,
                },
            });
        });
    }
    async handlePaymentFailure(merchantUserId, subscriptionId, invoiceId, reason) {
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const subscription = await db.customerSubscription.findUnique({
                where: { id: subscriptionId },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            const newFailedCount = (subscription.failedPaymentCount || 0) + 1;
            const exhausted = newFailedCount >= subscription.maxRetries;
            await db.customerSubscription.update({
                where: { id: subscriptionId },
                data: {
                    failedPaymentCount: newFailedCount,
                    // PAST_DUE on the first failure (not ACTIVE — a subscription with
                    // a failed charge isn't healthy), CANCELLED once retries run out.
                    status: exhausted
                        ? prisma_1.SubscriptionStatus.CANCELLED
                        : prisma_1.SubscriptionStatus.PAST_DUE,
                    endedAt: exhausted ? new Date() : undefined,
                    lastRetryAt: new Date(),
                    nextRetryAt: exhausted
                        ? null
                        : new Date(Date.now() + 24 * 60 * 60 * 1000),
                },
            });
            await db.subscriptionInvoice.update({
                where: { id: invoiceId },
                data: {
                    status: prisma_1.InvoiceStatus.FAILED,
                    metadata: { failureReason: reason, failureCount: newFailedCount },
                },
            });
        });
    }
    async updateSubscriptionAfterPayment(merchantUserId, subscriptionId, success) {
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const subscription = await db.customerSubscription.findUnique({
                where: { id: subscriptionId },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            if (success) {
                const nextBillingDate = this.calculateNextBillingDate(subscription.nextBillingDate, subscription.interval);
                await db.customerSubscription.update({
                    where: { id: subscriptionId },
                    data: {
                        status: prisma_1.SubscriptionStatus.ACTIVE,
                        failedPaymentCount: 0,
                        nextBillingDate,
                        nextRetryAt: null,
                    },
                });
            }
        });
    }
    // ================= ASYNC 3DS FINALIZATION (Kafka consumer entry point) =================
    /**
     *  Idempotent by design: the invoice is looked up by paymentIntentId
     *  (unique on SubscriptionInvoice) and only touched while it's still
     *  PENDING. A duplicate Kafka delivery, or a race with some other path
     *  that already resolved this invoice, is a safe no-op — it will NOT
     *  double-advance nextBillingDate or double-count a failure. */
    async handlePaymentIntentFinalized(event) {
        if (!event.subscriptionId)
            return;
        const invoice = await this.shardRouter.executeScoped(event.merchantUserId, async (db) => {
            return db.subscriptionInvoice.findUnique({
                where: {
                    paymentIntentId: event.paymentIntentId,
                    merchantId: event.merchantId,
                },
            });
        });
        if (!invoice) {
            logger_1.Logger.warn("payment.intent.finalized referenced an unknown invoice", {
                paymentIntentId: event.paymentIntentId,
                subscriptionId: event.subscriptionId,
            });
            return;
        }
        if (invoice.status !== prisma_1.InvoiceStatus.PENDING) {
            logger_1.Logger.info("payment.intent.finalized already applied — skipping duplicate delivery", { invoiceId: invoice.id, paymentIntentId: event.paymentIntentId });
            return;
        }
        if (event.succeeded) {
            await this.markInvoicePaid(event.merchantUserId, invoice.id, event.paymentIntentId);
            await this.updateSubscriptionAfterPayment(event.merchantUserId, event.subscriptionId, true);
        }
        else {
            await this.handlePaymentFailure(event.merchantUserId, event.subscriptionId, invoice.id, "Card authentication failed or was not completed");
        }
        logger_1.Logger.info("Subscription invoice resolved via payment.intent.finalized event", {
            subscriptionId: event.subscriptionId,
            invoiceId: invoice.id,
            paymentIntentId: event.paymentIntentId,
            succeeded: event.succeeded,
        });
    }
    // ================= SCHEDULER =================
    async processDueSubscriptions() {
        const now = new Date();
        const dueSubscriptions = (await this.shardRouter.executeGlobal(async (db) => {
            return db.customerSubscription.findMany({
                where: {
                    status: {
                        in: [prisma_1.SubscriptionStatus.ACTIVE, prisma_1.SubscriptionStatus.PAST_DUE],
                    },
                    nextBillingDate: { lte: now },
                    cancelAtPeriodEnd: false,
                    endedAt: null,
                },
                include: { plan: true },
            });
        })) ?? [];
        logger_1.Logger.info("Processing due subscriptions", {
            count: dueSubscriptions.length,
        });
        for (const subscription of dueSubscriptions) {
            try {
                const merchantUserId = await this.resolveMerchantUserId(subscription.merchantId);
                const pathEnvironment = subscription.environment === "LIVE" ? "live" : "test";
                const existingInvoice = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                    return db.subscriptionInvoice.findFirst({
                        where: {
                            subscriptionId: subscription.id,
                            status: prisma_1.InvoiceStatus.PENDING,
                            periodStart: subscription.nextBillingDate,
                        },
                    });
                });
                if (existingInvoice)
                    continue; // already generated this cycle
                await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                    const invoice = await this.createInvoice(db, {
                        merchantId: subscription.merchantId,
                        subscriptionId: subscription.id,
                        amount: Number(subscription.amount),
                        currency: subscription.currency,
                        periodStart: subscription.nextBillingDate,
                        periodEnd: this.calculateNextBillingDate(subscription.nextBillingDate, subscription.interval),
                        dueDate: now,
                        lineItems: [
                            {
                                description: `${subscription.plan.name} — ${subscription.interval.toLowerCase()} charge`,
                                amount: Number(subscription.amount),
                                quantity: 1,
                            },
                        ],
                    });
                    const paymentIntent = await this.paymentService.createPaymentIntent({
                        merchantId: subscription.merchantId,
                        amount: Number(subscription.amount),
                        currency: subscription.currency,
                        description: `Subscription renewal: ${subscription.plan.name}`,
                        paymentType: prisma_1.PaymentType.RECURRING,
                        subscriptionId: subscription.id,
                        metadata: {
                            subscriptionId: subscription.id,
                            invoiceId: invoice.id,
                            planName: subscription.plan.name,
                            isRecurring: true,
                        },
                    }, subscription.environment);
                    await db.subscriptionInvoice.update({
                        where: { id: invoice.id },
                        data: { paymentIntentId: paymentIntent.id },
                    });
                    await this.processSavedPaymentMethod(subscription, merchantUserId, invoice.id, paymentIntent.id, pathEnvironment);
                });
            }
            catch (error) {
                logger_1.Logger.error("Failed to process subscription", {
                    subscriptionId: subscription.id,
                    error: error.message,
                });
            }
        }
    }
    async retryFailedPayments() {
        const now = new Date();
        const retrySubscriptions = (await this.shardRouter.executeGlobal(async (db) => {
            return db.customerSubscription.findMany({
                where: {
                    status: prisma_1.SubscriptionStatus.PAST_DUE,
                    nextRetryAt: { lte: now },
                    failedPaymentCount: { lt: 3 },
                },
                include: {
                    plan: true,
                    invoices: {
                        where: { status: prisma_1.InvoiceStatus.FAILED },
                        orderBy: { createdAt: "desc" },
                        take: 1,
                    },
                },
            });
        })) ?? [];
        for (const subscription of retrySubscriptions) {
            const failedInvoice = subscription.invoices[0];
            if (!failedInvoice)
                continue;
            try {
                const merchantUserId = await this.resolveMerchantUserId(subscription.merchantId);
                const pathEnvironment = subscription.environment === "LIVE" ? "live" : "test";
                const paymentIntent = await this.paymentService.createPaymentIntent({
                    merchantId: subscription.merchantId,
                    amount: Number(subscription.amount),
                    currency: subscription.currency,
                    description: `Retry: ${subscription.plan.name}`,
                    paymentType: prisma_1.PaymentType.RECURRING,
                    subscriptionId: subscription.id,
                    metadata: {
                        subscriptionId: subscription.id,
                        invoiceId: failedInvoice.id,
                        isRetry: true,
                        retryCount: subscription.failedPaymentCount + 1,
                    },
                }, subscription.environment);
                // Re-link the failed invoice to the new attempt and reopen it —
                // the previous version created a new payment intent but never
                // updated the invoice, so it stayed pointed at the dead one.
                await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                    await db.subscriptionInvoice.update({
                        where: { id: failedInvoice.id },
                        data: {
                            paymentIntentId: paymentIntent.id,
                            status: prisma_1.InvoiceStatus.PENDING,
                        },
                    });
                });
                await this.processSavedPaymentMethod(subscription, merchantUserId, failedInvoice.id, paymentIntent.id, pathEnvironment);
            }
            catch (error) {
                logger_1.Logger.error("Failed to retry subscription payment", {
                    subscriptionId: subscription.id,
                    error: error.message,
                });
            }
        }
    }
    calculateNextBillingDate(fromDate, interval) {
        const date = new Date(fromDate);
        switch (interval) {
            case prisma_1.BillingInterval.DAILY:
                date.setDate(date.getDate() + 1);
                break;
            case prisma_1.BillingInterval.WEEKLY:
                date.setDate(date.getDate() + 7);
                break;
            case prisma_1.BillingInterval.MONTHLY:
                date.setMonth(date.getMonth() + 1);
                break;
            case prisma_1.BillingInterval.YEARLY:
                date.setFullYear(date.getFullYear() + 1);
                break;
        }
        return date;
    }
    // ================= LIFECYCLE =================
    async cancelSubscription(subscriptionId, merchantId, environment, cancelAtPeriodEnd = true) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const subscription = await db.customerSubscription.findFirst({
                where: { id: subscriptionId, merchantId, environment },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            if (cancelAtPeriodEnd) {
                await db.customerSubscription.update({
                    where: { id: subscriptionId },
                    data: { cancelAtPeriodEnd: true },
                });
                return { message: "Subscription will cancel at period end" };
            }
            await db.customerSubscription.update({
                where: { id: subscriptionId },
                data: {
                    status: prisma_1.SubscriptionStatus.CANCELLED,
                    canceledAt: new Date(),
                    endedAt: new Date(),
                },
            });
            return { message: "Subscription cancelled immediately" };
        });
    }
    async pauseSubscription(subscriptionId, merchantId, environment, reason, resumeAt) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const subscription = await db.customerSubscription.findFirst({
                where: { id: subscriptionId, merchantId, environment },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            if (subscription.status !== prisma_1.SubscriptionStatus.ACTIVE) {
                throw new Error("Cannot pause subscription in current status");
            }
            await db.customerSubscription.update({
                where: { id: subscriptionId },
                data: {
                    status: prisma_1.SubscriptionStatus.PAUSED,
                    pausedAt: new Date(),
                    pausedReason: reason,
                    pauseResumesAt: resumeAt,
                },
            });
            return { message: "Subscription paused" };
        });
    }
    async resumeSubscription(subscriptionId, merchantId, environment) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const subscription = await db.customerSubscription.findFirst({
                where: { id: subscriptionId, merchantId, environment },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            if (subscription.status !== prisma_1.SubscriptionStatus.PAUSED) {
                throw new Error("Cannot resume subscription in current status");
            }
            const nextBillingDate = this.calculateNextBillingDate(new Date(), subscription.interval);
            await db.customerSubscription.update({
                where: { id: subscriptionId },
                data: {
                    status: prisma_1.SubscriptionStatus.ACTIVE,
                    nextBillingDate,
                    pausedAt: null,
                    pausedReason: null,
                    pauseResumesAt: null,
                },
            });
            return { message: "Subscription resumed" };
        });
    }
    async getPlanLocator(planId) {
        return this.shardRouter.executeGlobal(async (db) => {
            const plan = await db.subscriptionPlan.findUnique({
                where: {
                    id: planId,
                },
                select: {
                    id: true,
                    merchantId: true,
                    environment: true,
                    merchant: {
                        select: {
                            userId: true,
                        },
                    },
                },
            });
            if (!plan)
                return null;
            return {
                merchantId: plan.merchantId,
                merchantUserId: plan.merchant.userId,
                environment: plan.environment,
            };
        });
    }
}
exports.CustomerSubscriptionService = CustomerSubscriptionService;
