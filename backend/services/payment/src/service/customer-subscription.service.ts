import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { CacheService } from "@shared/database/cache-service";
import { PaymentService } from "./payment.service";
import { PaymentActorService } from "./payment.actor.service";

import {
  BillingInterval,
  Currency,
  Environment,
  InvoiceStatus,
  PaymentMethod,
  PaymentType,
  SubscriptionPlanStatus,
  SubscriptionStatus,
} from "@shared/generated/prisma";

import { Decimal } from "@shared/generated/prisma/runtime/library";
import { Logger } from "@shared/logger/logger";

export class CustomerSubscriptionService {
  private cacheService: CacheService;
  private actorService: PaymentActorService;

  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
    private paymentService: PaymentService,
  ) {
    this.cacheService = new CacheService(redis, shardRouter);
    this.actorService = new PaymentActorService(shardRouter, redis);
  }

  private async resolveMerchantUserId(merchantId: string): Promise<string> {
    const merchantUserId =
      await this.cacheService.getMerchantUserId(merchantId);

    if (!merchantUserId) {
      throw new Error(`Merchant not found: ${merchantId}`);
    }

    return merchantUserId;
  }

  private async prepareSubscription(input: {
    planId: string;
    merchantUserId: string;
    paymentActorId?: string;
    customerRef?: string;
    customerEmail?: string;
    paymentMethod: PaymentMethod;
    paymentDetails: {
      cardToken?: string;
      cardLast4?: string;
      cardBrand?: string;
      bankAccountHash?: string;
      stripePaymentMethodId?: string;
    };
    environment: Environment;
    ipAddress?: string;
    userAgent?: string;
    deviceFingerprint?: string;
    startDate?: Date;
  }) {
    const {
      planId,
      merchantUserId,
      paymentMethod,
      paymentDetails,
      environment,
    } = input;

    const normalizedEmail =
      input.customerEmail?.trim().toLowerCase() || undefined;
    const customerRef = input.customerRef?.trim() || undefined;

    if (!customerRef && !normalizedEmail) {
      throw new Error(
        "Either customerRef or customerEmail is required to create a subscription",
      );
    }

    if (
      normalizedEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      throw new Error("customerEmail is not a valid email address");
    }

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const plan = await db.subscriptionPlan.findFirst({
        where: {
          id: planId,
          environment,
          status: SubscriptionPlanStatus.ACTIVE,
        },
      });

      if (!plan) throw new Error("Plan not found");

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
        SubscriptionStatus.TRIALING,
        SubscriptionStatus.ACTIVE,
        SubscriptionStatus.INCOMPLETE,
        SubscriptionStatus.PAST_DUE,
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
        throw new Error(
          "This customer already has an active subscription. Cancel or change the existing plan instead of creating a new one.",
        );
      }

      if (
        environment === Environment.LIVE &&
        paymentMethod === PaymentMethod.CARD &&
        !paymentDetails.stripePaymentMethodId
      ) {
        throw new Error(
          "stripePaymentMethodId is required for live card subscriptions",
        );
      }

      let paymentActorId = input.paymentActorId;

      if (!paymentActorId) {
        const actor = await this.actorService.findOrCreatePaymentActor(
          {
            deviceFingerprint: input.deviceFingerprint,
            ipAddress: input.ipAddress,
            bankAccountNumber: paymentDetails.bankAccountHash,
            senderName: normalizedEmail ?? customerRef,
            userAgent: input.userAgent,
          },
          merchantUserId,
        );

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
              ? SubscriptionStatus.TRIALING
              : SubscriptionStatus.INCOMPLETE,
            billingAnchor: startDate,
            nextBillingDate:
              trialEndDate ??
              this.calculateNextBillingDate(startDate, plan.interval),
            trialStartDate: isTrial ? startDate : null,
            trialEndDate,
            maxRetries: 3,
            stripePaymentMethodId:
              environment === Environment.LIVE
                ? paymentDetails.stripePaymentMethodId
                : null,
            metadata: {
              planName: plan.name,
              subscribedAt: now.toISOString(),
              paymentMethod,
            },
          },
        });
      } catch (err: any) {
        // NEW: catches the race the app-level check above can't — two
        // concurrent requests for the same customer both pass the findFirst
        // check, then one of these two inserts loses to the DB constraint.
        if (err.code === "P2002") {
          throw new Error(
            "This customer already has an active subscription. Cancel or change the existing plan instead of creating a new one.",
          );
        }
        throw err;
      }

      const invoice = await this.createInvoice(db, {
        merchantId: plan.merchantId,
        subscriptionId: subscription.id,
        amount: isTrial ? 0 : Number(plan.amount),
        currency: plan.currency,
        periodStart: startDate,
        periodEnd:
          trialEndDate ??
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
            status: InvoiceStatus.PAID,
            paidAt: now,
          },
        });

        Logger.info("Subscription started with trial", {
          subscriptionId: subscription.id,
          invoiceId: invoice.id,
          planId: plan.id,
          trialEndDate,
        });

        return {
          subscription,
          invoice: {
            ...invoice,
            status: InvoiceStatus.PAID,
            paidAt: now,
          },
          paymentIntent: null,
          requiresPayment: false,
          trial: true,
          trialEndDate,
        };
      }

      const paymentIntent = await this.paymentService.createPaymentIntentScoped(
        db,
        {
          merchantId: plan.merchantId,
          amount: Number(plan.amount),
          currency: plan.currency,
          description: `Initial subscription: ${plan.name}`,
          paymentType: PaymentType.RECURRING,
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
        },
        environment,
        merchantUserId,
      );

      await db.subscriptionInvoice.update({
        where: {
          id: invoice.id,
        },

        data: {
          paymentIntentId: paymentIntent.id,
        },
      });

      Logger.info("Subscription checkout prepared", {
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

  async createSubscription(input: {
    planId: string;
    merchantUserId: string;
    paymentActorId?: string;
    customerRef?: string;
    customerEmail?: string;
    paymentMethod: PaymentMethod;
    paymentDetails: {
      cardToken?: string;
      cardLast4?: string;
      cardBrand?: string;
      bankAccountHash?: string;
      stripePaymentMethodId?: string;
    };
    environment: Environment;
    ipAddress?: string;
    userAgent?: string;
    deviceFingerprint?: string;
    startDate?: Date;
  }) {
    const prepared = await this.prepareSubscription(input);

    // Trial subscription — nothing to charge.
    if (prepared.trial) {
      return prepared;
    }

    if (!prepared.paymentIntent) {
      throw new Error(
        "Payment intent was not created for a non-trial subscription",
      );
    }

    /*
     * Step 1: confirm the internal EBINUM payment intent.
     */
    await this.paymentService.confirmPaymentIntent(
      prepared.paymentIntent.id,
      input.environment === Environment.LIVE ? "live" : "test",
    );

    /*
     * Step 2: actually process/charge the payment.
     */
    const paymentResult = await this.paymentService.processPayment(
      {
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
      },
      input.environment === Environment.LIVE ? "live" : "test",
    );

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

  async createInvoice(
    db: any,
    input: {
      merchantId: string;
      subscriptionId: string;
      amount: number;
      currency: Currency;
      periodStart: Date;
      periodEnd: Date;
      dueDate: Date;
      lineItems?: any[];
    },
  ) {
    const invoiceNumber = `INV-${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 8)
      .toUpperCase()}`;

    return db.subscriptionInvoice.create({
      data: {
        merchantId: input.merchantId,
        subscriptionId: input.subscriptionId,
        invoiceNumber,
        amount: new Decimal(input.amount),
        currency: input.currency,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        dueDate: input.dueDate,
        status: InvoiceStatus.PENDING,
        metadata: {
          lineItems: input.lineItems || [],
        },
      },
    });
  }

  private async processSavedPaymentMethod(
    subscription: {
      id: string;
      plan: {
        name: string;
      };
      stripePaymentMethodId: string | null;
    },
    merchantUserId: string,
    invoiceId: string,
    paymentIntentId: string,
    pathEnvironment: "test" | "live",
  ) {
    try {
      let result;

      if (pathEnvironment === "live") {
        if (!subscription.stripePaymentMethodId) {
          throw new Error(
            "No saved payment method on file for this subscription",
          );
        }

        result = await this.paymentService.processPayment(
          {
            paymentIntentId,
            paymentMethod: PaymentMethod.CARD,
            stripePaymentMethodId: subscription.stripePaymentMethodId,
            offSession: true,
          } as any,
          "live",
        );
      } else {
        result = await this.paymentService.processPayment(
          {
            paymentIntentId,
            paymentMethod: PaymentMethod.CARD,
          },
          "test",
        );
      }

      if (result.status === "SUCCEEDED") {
        await this.markInvoicePaid(merchantUserId, invoiceId, paymentIntentId);

        await this.updateSubscriptionAfterPayment(
          merchantUserId,
          subscription.id,
          true,
        );
      } else if (result.status !== "requires_action") {
        await this.handlePaymentFailure(
          merchantUserId,
          subscription.id,
          invoiceId,
          result.failureReason || "Renewal payment failed",
        );
      }

      Logger.info("Processed saved payment method for subscription", {
        subscriptionId: subscription.id,
        invoiceId,
        paymentIntentId,
        status: result.status,
      });

      return result;
    } catch (error: any) {
      await this.handlePaymentFailure(
        merchantUserId,
        subscription.id,
        invoiceId,
        error.message,
      );

      Logger.error("Failed to charge saved payment method", {
        subscriptionId: subscription.id,
        invoiceId,
        error: error.message,
      });

      return null;
    }
  }

  async markInvoicePaid(
    merchantUserId: string,
    invoiceId: string,
    paymentIntentId: string,
  ) {
    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      return db.subscriptionInvoice.update({
        where: {
          id: invoiceId,
        },
        data: {
          status: InvoiceStatus.PAID,
          paidAt: new Date(),
          paymentIntentId,
        },
      });
    });
  }

  async handlePaymentFailure(
    merchantUserId: string,
    subscriptionId: string,
    invoiceId: string,
    reason: string,
  ) {
    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const subscription = await db.customerSubscription.findUnique({
        where: {
          id: subscriptionId,
        },
      });
      if (!subscription) throw new Error("Subscription not found");

      const newFailedCount = (subscription.failedPaymentCount || 0) + 1;
      const exhausted = newFailedCount >= subscription.maxRetries;

      await db.customerSubscription.update({
        where: {
          id: subscriptionId,
        },

        data: {
          failedPaymentCount: newFailedCount,
          status: exhausted
            ? SubscriptionStatus.CANCELLED
            : SubscriptionStatus.PAST_DUE,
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
          status: InvoiceStatus.FAILED,
          metadata: {
            failureReason: reason,
            failureCount: newFailedCount,
          },
        },
      });
    });
  }

  async updateSubscriptionAfterPayment(
    merchantUserId: string,
    subscriptionId: string,
    success: boolean,
  ) {
    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const subscription = await db.customerSubscription.findUnique({
        where: {
          id: subscriptionId,
        },
      });
      if (!subscription) throw new Error("Subscription not found");
      if (!success) return;

      const nextBillingDate = this.calculateNextBillingDate(
        subscription.nextBillingDate,
        subscription.interval,
      );

      await db.customerSubscription.update({
        where: {
          id: subscriptionId,
        },
        data: {
          status: SubscriptionStatus.ACTIVE,
          failedPaymentCount: 0,
          nextBillingDate,
          nextRetryAt: null,
        },
      });
    });
  }

  async handlePaymentIntentFinalized(event: {
    paymentIntentId: string;
    subscriptionId: string | null;
    merchantId: string;
    merchantUserId: string;
    succeeded: boolean;
  }) {
    if (!event.subscriptionId) return;

    const invoice = await this.shardRouter.executeScoped(
      event.merchantUserId,
      async (db) => {
        return db.subscriptionInvoice.findFirst({
          where: {
            paymentIntentId: event.paymentIntentId,
            merchantId: event.merchantId,
          },
        });
      },
    );

    if (!invoice) {
      Logger.warn("payment.intent.finalized referenced an unknown invoice", {
        paymentIntentId: event.paymentIntentId,
        subscriptionId: event.subscriptionId,
      });
      return;
    }

    if (invoice.status !== InvoiceStatus.PENDING) {
      Logger.info(
        "payment.intent.finalized already applied — skipping duplicate delivery",
        {
          invoiceId: invoice.id,
          paymentIntentId: event.paymentIntentId,
        },
      );
      return;
    }

    if (event.succeeded) {
      await this.markInvoicePaid(
        event.merchantUserId,
        invoice.id,
        event.paymentIntentId,
      );
      await this.updateSubscriptionAfterPayment(
        event.merchantUserId,
        event.subscriptionId,
        true,
      );
    } else {
      await this.handlePaymentFailure(
        event.merchantUserId,
        event.subscriptionId,
        invoice.id,
        "Card authentication failed or was not completed",
      );
    }

    Logger.info(
      "Subscription invoice resolved via payment.intent.finalized event",
      {
        subscriptionId: event.subscriptionId,
        invoiceId: invoice.id,
        paymentIntentId: event.paymentIntentId,
        succeeded: event.succeeded,
      },
    );
  }

  async processDueSubscriptions(): Promise<void> {
    const now = new Date();

    const dueSubscriptions =
      (await this.shardRouter.executeGlobal(async (db) => {
        return db.customerSubscription.findMany({
          where: {
            status: {
              in: [
                SubscriptionStatus.TRIALING,
                SubscriptionStatus.ACTIVE,
                SubscriptionStatus.PAST_DUE,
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

    Logger.info("Processing due subscriptions", {
      count: dueSubscriptions.length,
    });

    for (const subscription of dueSubscriptions) {
      try {
        const merchantUserId = await this.resolveMerchantUserId(
          subscription.merchantId,
        );

        const pathEnvironment =
          subscription.environment === Environment.LIVE ? "live" : "test";

        const existingInvoice = await this.shardRouter.executeScoped(
          merchantUserId,
          async (db) => {
            return db.subscriptionInvoice.findFirst({
              where: {
                subscriptionId: subscription.id,
                status: InvoiceStatus.PENDING,
                periodStart: subscription.nextBillingDate,
              },
            });
          },
        );

        if (existingInvoice) continue;

        const isTrialEnding =
          subscription.status === SubscriptionStatus.TRIALING &&
          subscription.trialEndDate !== null &&
          subscription.nextBillingDate >= subscription.trialEndDate;

        await this.shardRouter.executeScoped(merchantUserId, async (db) => {
          const periodStart = subscription.nextBillingDate;
          const periodEnd = this.calculateNextBillingDate(
            periodStart,
            subscription.interval,
          );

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

          const paymentIntent = await this.paymentService.createPaymentIntent(
            {
              merchantId: subscription.merchantId,
              amount: Number(subscription.amount),
              currency: subscription.currency,
              description: `Subscription renewal: ${subscription.plan.name}`,
              paymentType: PaymentType.RECURRING,
              subscriptionId: subscription.id,
              metadata: {
                subscriptionId: subscription.id,
                invoiceId: invoice.id,
                planName: subscription.plan.name,
                isRecurring: true,
                isTrialEnding,
              },
            },

            subscription.environment,
          );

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
                status: SubscriptionStatus.INCOMPLETE,
              },
            });
          }

          await this.processSavedPaymentMethod(
            subscription,
            merchantUserId,
            invoice.id,
            paymentIntent.id,
            pathEnvironment,
          );
        });
      } catch (error: any) {
        Logger.error("Failed to process subscription", {
          subscriptionId: subscription.id,
          error: error.message,
        });
      }
    }
  }

  async retryFailedPayments(): Promise<void> {
    const now = new Date();

    const retrySubscriptions =
      (await this.shardRouter.executeGlobal(async (db) => {
        return db.customerSubscription.findMany({
          where: {
            status: SubscriptionStatus.PAST_DUE,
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
                status: InvoiceStatus.FAILED,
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

      if (!failedInvoice) continue;

      try {
        const merchantUserId = await this.resolveMerchantUserId(
          subscription.merchantId,
        );

        const pathEnvironment =
          subscription.environment === Environment.LIVE ? "live" : "test";

        const paymentIntent = await this.paymentService.createPaymentIntent(
          {
            merchantId: subscription.merchantId,
            amount: Number(subscription.amount),
            currency: subscription.currency,
            description: `Retry: ${subscription.plan.name}`,
            paymentType: PaymentType.RECURRING,
            subscriptionId: subscription.id,
            metadata: {
              subscriptionId: subscription.id,
              invoiceId: failedInvoice.id,
              isRetry: true,
              retryCount: subscription.failedPaymentCount + 1,
            },
          },
          subscription.environment,
        );

        await this.shardRouter.executeScoped(merchantUserId, async (db) => {
          await db.subscriptionInvoice.update({
            where: {
              id: failedInvoice.id,
            },
            data: {
              paymentIntentId: paymentIntent.id,
              status: InvoiceStatus.PENDING,
            },
          });
        });

        await this.processSavedPaymentMethod(
          subscription,
          merchantUserId,
          failedInvoice.id,
          paymentIntent.id,
          pathEnvironment,
        );
      } catch (error: any) {
        Logger.error("Failed to retry subscription payment", {
          subscriptionId: subscription.id,
          error: error.message,
        });
      }
    }
  }

  private calculateNextBillingDate(
    fromDate: Date,
    interval: BillingInterval,
  ): Date {
    const date = new Date(fromDate);

    switch (interval) {
      case BillingInterval.DAILY:
        date.setDate(date.getDate() + 1);
        break;

      case BillingInterval.WEEKLY:
        date.setDate(date.getDate() + 7);
        break;

      case BillingInterval.MONTHLY:
        date.setMonth(date.getMonth() + 1);
        break;

      case BillingInterval.YEARLY:
        date.setFullYear(date.getFullYear() + 1);
        break;
    }
    return date;
  }

  async cancelSubscription(
    subscriptionId: string,
    merchantId: string,
    environment: Environment,
    cancelAtPeriodEnd: boolean = true,
  ) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const subscription = await db.customerSubscription.findFirst({
        where: {
          id: subscriptionId,
          merchantId,
          environment,
        },
      });

      if (!subscription) throw new Error("Subscription not found");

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
          status: SubscriptionStatus.CANCELLED,
          canceledAt: new Date(),
          endedAt: new Date(),
        },
      });

      return {
        message: "Subscription cancelled immediately",
      };
    });
  }

  async pauseSubscription(
    subscriptionId: string,
    merchantId: string,
    environment: Environment,
    reason?: string,
    resumeAt?: Date,
  ) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const subscription = await db.customerSubscription.findFirst({
        where: {
          id: subscriptionId,
          merchantId,
          environment,
        },
      });

      if (!subscription) throw new Error("Subscription not found");
      if (subscription.status !== SubscriptionStatus.ACTIVE)
        throw new Error("Cannot pause subscription in current status");

      await db.customerSubscription.update({
        where: {
          id: subscriptionId,
        },
        data: {
          status: SubscriptionStatus.PAUSED,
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

  async resumeSubscription(
    subscriptionId: string,
    merchantId: string,
    environment: Environment,
  ) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const subscription = await db.customerSubscription.findFirst({
        where: {
          id: subscriptionId,
          merchantId,
          environment,
        },
      });

      if (!subscription) throw new Error("Subscription not found");
      if (subscription.status !== SubscriptionStatus.PAUSED)
        throw new Error("Cannot resume subscription in current status");

      const nextBillingDate = this.calculateNextBillingDate(
        new Date(),
        subscription.interval,
      );

      await db.customerSubscription.update({
        where: {
          id: subscriptionId,
        },
        data: {
          status: SubscriptionStatus.ACTIVE,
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

  async getPlanLocator(planId: string): Promise<{
    merchantId: string;
    merchantUserId: string;
    environment: Environment;
  } | null> {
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

      if (!plan) return null;

      return {
        merchantId: plan.merchantId,
        merchantUserId: plan.merchant.userId,
        environment: plan.environment,
      };
    });
  }
}
