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
    prepareSubscription(input: {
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
            merchantId: string;
            id: string;
            amount: Decimal;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.SubscriptionStatus;
            createdAt: Date;
            paymentActorId: string | null;
            updatedAt: Date;
            planId: string;
            customerRef: string | null;
            interval: import("@shared/generated/prisma").$Enums.BillingInterval;
            stripeCustomerId: string | null;
            stripePaymentMethodId: string | null;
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
            pausedAt: Date | null;
            pausedReason: string | null;
            pauseResumesAt: Date | null;
        };
        invoice: any;
        paymentIntent: null;
        requiresPayment: boolean;
        trial: boolean;
        trialEndDate: Date | null;
    } | {
        subscription: {
            merchantId: string;
            id: string;
            amount: Decimal;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.SubscriptionStatus;
            createdAt: Date;
            paymentActorId: string | null;
            updatedAt: Date;
            planId: string;
            customerRef: string | null;
            interval: import("@shared/generated/prisma").$Enums.BillingInterval;
            stripeCustomerId: string | null;
            stripePaymentMethodId: string | null;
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
            pausedAt: Date | null;
            pausedReason: string | null;
            pauseResumesAt: Date | null;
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
        trial: boolean;
        trialEndDate: null;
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
    private processSavedPaymentMethod;
    markInvoicePaid(merchantUserId: string, invoiceId: string, paymentIntentId: string): Promise<{
        merchantId: string;
        id: string;
        amount: Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        status: import("@shared/generated/prisma").$Enums.InvoiceStatus;
        createdAt: Date;
        subscriptionId: string;
        paymentIntentId: string | null;
        updatedAt: Date;
        dueDate: Date;
        paidAt: Date | null;
        invoiceNumber: string | null;
        periodStart: Date;
        periodEnd: Date;
    }>;
    handlePaymentFailure(merchantUserId: string, subscriptionId: string, invoiceId: string, reason: string): Promise<void>;
    updateSubscriptionAfterPayment(merchantUserId: string, subscriptionId: string, success: boolean): Promise<void>;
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
