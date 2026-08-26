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
        if (!merchantUserId) {
            throw new Error(`Merchant not found: ${merchantId}`);
        }
        return merchantUserId;
    }
    async prepareSubscription(input) {
        const { planId, merchantUserId, paymentMethod, paymentDetails, environment, } = input;
        const normalizedEmail = input.customerEmail?.trim().toLowerCase() || undefined;
        const customerRef = input.customerRef?.trim() || undefined;
        if (!customerRef && !normalizedEmail) {
            throw new Error("Either customerRef or customerEmail is required to create a subscription");
        }
        if (normalizedEmail &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            throw new Error("customerEmail is not a valid email address");
        }
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const plan = await db.subscriptionPlan.findFirst({
                where: {
                    id: planId,
                    environment,
                    status: prisma_1.SubscriptionPlanStatus.ACTIVE,
                },
            });
            if (!plan)
                throw new Error("Plan not found");
            const planMerchant = await db.merchant.findUnique({
                where: {
                    id: plan.merchantId,
                },
                select: {
                    userId: true,
                },
            });
            if (!planMerchant || planMerchant.userId !== merchantUserId) {
                throw new Error("You are not authorized to subscribe to this plan");
            }
            const activeStatuses = [
                prisma_1.SubscriptionStatus.TRIALING,
                prisma_1.SubscriptionStatus.ACTIVE,
                prisma_1.SubscriptionStatus.INCOMPLETE,
                prisma_1.SubscriptionStatus.PAST_DUE,
            ];
            const existingSubscription = await db.customerSubscription.findFirst({
                where: {
                    merchantId: plan.merchantId,
                    environment,
                    status: { in: activeStatuses },
                    OR: [
                        ...(customerRef ? [{ customerRef }] : []),
                        ...(normalizedEmail ? [{ customerEmail: normalizedEmail }] : []),
                    ],
                },
            });
            if (existingSubscription) {
                throw new Error("This customer already has an active subscription. Cancel or change the existing plan instead of creating a new one.");
            }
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
                    senderName: normalizedEmail ?? customerRef,
                    userAgent: input.userAgent,
                }, merchantUserId);
                paymentActorId = actor.id;
            }
            const now = new Date();
            const startDate = input.startDate ?? now;
            if (startDate < now)
                throw new Error("Subscription startDate cannot be in the past");
            const trialDays = plan.trialPeriodDays ?? 0;
            const isTrial = trialDays > 0;
            const trialEndDate = isTrial
                ? new Date(startDate.getTime() + trialDays * 24 * 60 * 60 * 1000)
                : null;
            let subscription;
            try {
                subscription = await db.customerSubscription.create({
                    data: {
                        planId: plan.id,
                        merchantId: plan.merchantId,
                        paymentActorId,
                        customerRef,
                        customerEmail: normalizedEmail,
                        amount: plan.amount,
                        currency: plan.currency,
                        interval: plan.interval,
                        environment,
                        status: isTrial
                            ? prisma_1.SubscriptionStatus.TRIALING
                            : prisma_1.SubscriptionStatus.INCOMPLETE,
                        billingAnchor: startDate,
                        nextBillingDate: trialEndDate ??
                            this.calculateNextBillingDate(startDate, plan.interval),
                        trialStartDate: isTrial ? startDate : null,
                        trialEndDate,
                        maxRetries: 3,
                        stripePaymentMethodId: environment === prisma_1.Environment.LIVE
                            ? paymentDetails.stripePaymentMethodId
                            : null,
                        metadata: {
                            planName: plan.name,
                            subscribedAt: now.toISOString(),
                            paymentMethod,
                        },
                    },
                });
            }
            catch (err) {
                // NEW: catches the race the app-level check above can't — two
                // concurrent requests for the same customer both pass the findFirst
                // check, then one of these two inserts loses to the DB constraint.
                if (err.code === "P2002") {
                    throw new Error("This customer already has an active subscription. Cancel or change the existing plan instead of creating a new one.");
                }
                throw err;
            }
            const invoice = await this.createInvoice(db, {
                merchantId: plan.merchantId,
                subscriptionId: subscription.id,
                amount: isTrial ? 0 : Number(plan.amount),
                currency: plan.currency,
                periodStart: startDate,
                periodEnd: trialEndDate ??
                    this.calculateNextBillingDate(startDate, plan.interval),
                dueDate: startDate,
                lineItems: [
                    {
                        description: plan.description || plan.name,
                        amount: isTrial ? 0 : Number(plan.amount),
                        quantity: 1,
                        isTrial,
                    },
                ],
            });
            if (isTrial) {
                await db.subscriptionInvoice.update({
                    where: {
                        id: invoice.id,
                    },
                    data: {
                        status: prisma_1.InvoiceStatus.PAID,
                        paidAt: now,
                    },
                });
                logger_1.Logger.info("Subscription started with trial", {
                    subscriptionId: subscription.id,
                    invoiceId: invoice.id,
                    planId: plan.id,
                    trialEndDate,
                });
                return {
                    subscription,
                    invoice: {
                        ...invoice,
                        status: prisma_1.InvoiceStatus.PAID,
                        paidAt: now,
                    },
                    paymentIntent: null,
                    requiresPayment: false,
                    trial: true,
                    trialEndDate,
                };
            }
            const paymentIntent = await this.paymentService.createPaymentIntentScoped(db, {
                merchantId: plan.merchantId,
                amount: Number(plan.amount),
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
                    isTrial: false,
                    invoiceId: invoice.id,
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
            logger_1.Logger.info("Subscription checkout prepared", {
                subscriptionId: subscription.id,
                invoiceId: invoice.id,
                paymentIntentId: paymentIntent.id,
                planId: plan.id,
                amount: Number(plan.amount),
                environment,
            });
            return {
                subscription,
                invoice,
                paymentIntent,
                requiresPayment: true,
                trial: false,
                trialEndDate: null,
            };
        });
    }
    async createSubscription(input) {
        const prepared = await this.prepareSubscription(input);
        // Trial subscription — nothing to charge.
        if (prepared.trial) {
            return prepared;
        }
        if (!prepared.paymentIntent) {
            throw new Error("Payment intent was not created for a non-trial subscription");
        }
        /*
         * Step 1: confirm the internal EBINUM payment intent.
         */
        await this.paymentService.confirmPaymentIntent(prepared.paymentIntent.id, input.environment === prisma_1.Environment.LIVE ? "live" : "test");
        /*
         * Step 2: actually process/charge the payment.
         */
        const paymentResult = await this.paymentService.processPayment({
            paymentIntentId: prepared.paymentIntent.id,
            paymentMethod: input.paymentMethod,
            cardToken: input.paymentDetails.cardToken,
            cardLast4: input.paymentDetails.cardLast4,
            cardBrand: input.paymentDetails.cardBrand,
            stripePaymentMethodId: input.paymentDetails.stripePaymentMethodId,
            ipAddress: input.ipAddress,
            userAgent: input.userAgent,
            deviceFingerprint: input.deviceFingerprint,
            /*
             * Initial subscription payment is an ON-SESSION payment.
             */
            offSession: false,
        }, input.environment === prisma_1.Environment.LIVE ? "live" : "test");
        if (paymentResult.status === "requires_action") {
            return {
                ...prepared,
                payment: paymentResult,
                requiresPayment: true,
                requiresAction: true,
                trial: false,
            };
        }
        return {
            ...prepared,
            payment: paymentResult,
            requiresPayment: false,
            requiresAction: false,
            trial: false,
        };
    }
    async createInvoice(db, input) {
        const invoiceNumber = `INV-${Date.now()}-${Math.random()
            .toString(36)
            .substring(2, 8)
            .toUpperCase()}`;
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
                metadata: {
                    lineItems: input.lineItems || [],
                },
            },
        });
    }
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
                result = await this.paymentService.processPayment({
                    paymentIntentId,
                    paymentMethod: prisma_1.PaymentMethod.CARD,
                }, "test");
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
            return db.subscriptionInvoice.update({
                where: {
                    id: invoiceId,
                },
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
                where: {
                    id: subscriptionId,
                },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            const newFailedCount = (subscription.failedPaymentCount || 0) + 1;
            const exhausted = newFailedCount >= subscription.maxRetries;
            await db.customerSubscription.update({
                where: {
                    id: subscriptionId,
                },
                data: {
                    failedPaymentCount: newFailedCount,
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
                where: {
                    id: invoiceId,
                },
                data: {
                    status: prisma_1.InvoiceStatus.FAILED,
                    metadata: {
                        failureReason: reason,
                        failureCount: newFailedCount,
                    },
                },
            });
        });
    }
    async updateSubscriptionAfterPayment(merchantUserId, subscriptionId, success) {
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const subscription = await db.customerSubscription.findUnique({
                where: {
                    id: subscriptionId,
                },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            if (!success)
                return;
            const nextBillingDate = this.calculateNextBillingDate(subscription.nextBillingDate, subscription.interval);
            await db.customerSubscription.update({
                where: {
                    id: subscriptionId,
                },
                data: {
                    status: prisma_1.SubscriptionStatus.ACTIVE,
                    failedPaymentCount: 0,
                    nextBillingDate,
                    nextRetryAt: null,
                },
            });
        });
    }
    async handlePaymentIntentFinalized(event) {
        if (!event.subscriptionId)
            return;
        const invoice = await this.shardRouter.executeScoped(event.merchantUserId, async (db) => {
            return db.subscriptionInvoice.findFirst({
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
            logger_1.Logger.info("payment.intent.finalized already applied — skipping duplicate delivery", {
                invoiceId: invoice.id,
                paymentIntentId: event.paymentIntentId,
            });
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
    async processDueSubscriptions() {
        const now = new Date();
        const dueSubscriptions = (await this.shardRouter.executeGlobal(async (db) => {
            return db.customerSubscription.findMany({
                where: {
                    status: {
                        in: [
                            prisma_1.SubscriptionStatus.TRIALING,
                            prisma_1.SubscriptionStatus.ACTIVE,
                            prisma_1.SubscriptionStatus.PAST_DUE,
                        ],
                    },
                    nextBillingDate: {
                        lte: now,
                    },
                    cancelAtPeriodEnd: false,
                    endedAt: null,
                },
                include: {
                    plan: true,
                },
            });
        })) ?? [];
        logger_1.Logger.info("Processing due subscriptions", {
            count: dueSubscriptions.length,
        });
        for (const subscription of dueSubscriptions) {
            try {
                const merchantUserId = await this.resolveMerchantUserId(subscription.merchantId);
                const pathEnvironment = subscription.environment === prisma_1.Environment.LIVE ? "live" : "test";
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
                    continue;
                const isTrialEnding = subscription.status === prisma_1.SubscriptionStatus.TRIALING &&
                    subscription.trialEndDate !== null &&
                    subscription.nextBillingDate >= subscription.trialEndDate;
                await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                    const periodStart = subscription.nextBillingDate;
                    const periodEnd = this.calculateNextBillingDate(periodStart, subscription.interval);
                    const invoice = await this.createInvoice(db, {
                        merchantId: subscription.merchantId,
                        subscriptionId: subscription.id,
                        amount: Number(subscription.amount),
                        currency: subscription.currency,
                        periodStart,
                        periodEnd,
                        dueDate: now,
                        lineItems: [
                            {
                                description: `${subscription.plan.name} — ${subscription.interval.toLowerCase()} charge`,
                                amount: Number(subscription.amount),
                                quantity: 1,
                                isTrialEnding,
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
                            isTrialEnding,
                        },
                    }, subscription.environment);
                    await db.subscriptionInvoice.update({
                        where: {
                            id: invoice.id,
                        },
                        data: {
                            paymentIntentId: paymentIntent.id,
                        },
                    });
                    if (isTrialEnding) {
                        await db.customerSubscription.update({
                            where: {
                                id: subscription.id,
                            },
                            data: {
                                status: prisma_1.SubscriptionStatus.INCOMPLETE,
                            },
                        });
                    }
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
                    nextRetryAt: {
                        lte: now,
                    },
                    failedPaymentCount: {
                        lt: 3,
                    },
                },
                include: {
                    plan: true,
                    invoices: {
                        where: {
                            status: prisma_1.InvoiceStatus.FAILED,
                        },
                        orderBy: {
                            createdAt: "desc",
                        },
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
                const pathEnvironment = subscription.environment === prisma_1.Environment.LIVE ? "live" : "test";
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
                await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                    await db.subscriptionInvoice.update({
                        where: {
                            id: failedInvoice.id,
                        },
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
    async cancelSubscription(subscriptionId, merchantId, environment, cancelAtPeriodEnd = true) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const subscription = await db.customerSubscription.findFirst({
                where: {
                    id: subscriptionId,
                    merchantId,
                    environment,
                },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            if (cancelAtPeriodEnd) {
                await db.customerSubscription.update({
                    where: {
                        id: subscriptionId,
                    },
                    data: {
                        cancelAtPeriodEnd: true,
                    },
                });
                return {
                    message: "Subscription will cancel at period end",
                };
            }
            await db.customerSubscription.update({
                where: {
                    id: subscriptionId,
                },
                data: {
                    status: prisma_1.SubscriptionStatus.CANCELLED,
                    canceledAt: new Date(),
                    endedAt: new Date(),
                },
            });
            return {
                message: "Subscription cancelled immediately",
            };
        });
    }
    async pauseSubscription(subscriptionId, merchantId, environment, reason, resumeAt) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const subscription = await db.customerSubscription.findFirst({
                where: {
                    id: subscriptionId,
                    merchantId,
                    environment,
                },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            if (subscription.status !== prisma_1.SubscriptionStatus.ACTIVE)
                throw new Error("Cannot pause subscription in current status");
            await db.customerSubscription.update({
                where: {
                    id: subscriptionId,
                },
                data: {
                    status: prisma_1.SubscriptionStatus.PAUSED,
                    pausedAt: new Date(),
                    pausedReason: reason,
                    pauseResumesAt: resumeAt,
                },
            });
            return {
                message: "Subscription paused",
            };
        });
    }
    async resumeSubscription(subscriptionId, merchantId, environment) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const subscription = await db.customerSubscription.findFirst({
                where: {
                    id: subscriptionId,
                    merchantId,
                    environment,
                },
            });
            if (!subscription)
                throw new Error("Subscription not found");
            if (subscription.status !== prisma_1.SubscriptionStatus.PAUSED)
                throw new Error("Cannot resume subscription in current status");
            const nextBillingDate = this.calculateNextBillingDate(new Date(), subscription.interval);
            await db.customerSubscription.update({
                where: {
                    id: subscriptionId,
                },
                data: {
                    status: prisma_1.SubscriptionStatus.ACTIVE,
                    nextBillingDate,
                    pausedAt: null,
                    pausedReason: null,
                    pauseResumesAt: null,
                },
            });
            return {
                message: "Subscription resumed",
            };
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
