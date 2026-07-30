import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { PaymentService } from "./payment.service";
import { Currency, Environment, PaymentMethod } from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
export declare class CustomerSubscriptionService {
    private shardRouter;
    private redis;
    private paymentService;
    private cacheService;
    private actorService;
    constructor(shardRouter: ShardRouter, redis: RedisClient, paymentService: PaymentService);
    private resolveMerchantUserId;
    subscribeToPlan(input: {
        planId: string;
        merchantUserId: string;
        paymentActorId?: string;
        customerRef?: string;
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
    }): Promise<{
        subscription: {
            id: string;
            customerRef: string | null;
            amount: Decimal;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            interval: import("@shared/generated/prisma").$Enums.BillingInterval;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            stripeCustomerId: string | null;
            stripePaymentMethodId: string | null;
            status: import("@shared/generated/prisma").$Enums.SubscriptionStatus;
            billingAnchor: Date;
            nextBillingDate: Date;
            trialStartDate: Date | null;
            trialEndDate: Date | null;
            cancelAtPeriodEnd: boolean;
            canceledAt: Date | null;
            endedAt: Date | null;
            failedPaymentCount: number;
            maxRetries: number;
            lastRetryAt: Date | null;
            nextRetryAt: Date | null;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            pausedAt: Date | null;
            pausedReason: string | null;
            pauseResumesAt: Date | null;
            createdAt: Date;
            updatedAt: Date;
            planId: string;
            merchantId: string;
            paymentActorId: string | null;
        };
        invoice: any;
        paymentIntent: {
            id: any;
            amount: any;
            currency: any;
            status: any;
            environment: any;
            riskAnalysis: {
                score: number;
                level: "LOW" | "MEDIUM" | "HIGH";
                recommendation: "APPROVE";
                signals: never[];
            };
            expiresAt: any;
        };
        requiresPayment: boolean;
        firstPaymentResult: any;
    }>;
    createInvoice(db: any, input: {
        merchantId: string;
        subscriptionId: string;
        amount: number;
        currency: Currency;
        periodStart: Date;
        periodEnd: Date;
        dueDate: Date;
        lineItems?: any[];
    }): Promise<any>;
    /** Customer-present charge — used only for the very first payment on a
     *  subscription, where paymentDetails comes fresh from the checkout form. */
    processSubscriptionPayment(subscriptionId: string, merchantUserId: string, invoiceId: string, paymentIntentId: string, environment: Environment, paymentMethod: PaymentMethod, paymentDetails: {
        cardToken?: string;
        cardLast4?: string;
        cardBrand?: string;
        stripePaymentMethodId?: string;
    }): Promise<any>;
    /** Unattended charge — used for scheduled renewals and retries, against
     *  the stripePaymentMethodId captured at subscribe time. */
    private processSavedPaymentMethod;
    markInvoicePaid(merchantUserId: string, invoiceId: string, paymentIntentId: string): Promise<void>;
    handlePaymentFailure(merchantUserId: string, subscriptionId: string, invoiceId: string, reason: string): Promise<void>;
    updateSubscriptionAfterPayment(merchantUserId: string, subscriptionId: string, success: boolean): Promise<void>;
    /**
     *  Idempotent by design: the invoice is looked up by paymentIntentId
     *  (unique on SubscriptionInvoice) and only touched while it's still
     *  PENDING. A duplicate Kafka delivery, or a race with some other path
     *  that already resolved this invoice, is a safe no-op — it will NOT
     *  double-advance nextBillingDate or double-count a failure. */
    handlePaymentIntentFinalized(event: {
        paymentIntentId: string;
        subscriptionId: string | null;
        merchantId: string;
        merchantUserId: string;
        succeeded: boolean;
    }): Promise<void>;
    processDueSubscriptions(): Promise<void>;
    retryFailedPayments(): Promise<void>;
    private calculateNextBillingDate;
    cancelSubscription(subscriptionId: string, merchantId: string, environment: Environment, cancelAtPeriodEnd?: boolean): Promise<{
        message: string;
    }>;
    pauseSubscription(subscriptionId: string, merchantId: string, environment: Environment, reason?: string, resumeAt?: Date): Promise<{
        message: string;
    }>;
    resumeSubscription(subscriptionId: string, merchantId: string, environment: Environment): Promise<{
        message: string;
    }>;
    getPlanLocator(planId: string): Promise<{
        merchantId: string;
        merchantUserId: string;
        environment: Environment;
    } | null>;
}
