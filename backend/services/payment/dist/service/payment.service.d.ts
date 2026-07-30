import { Environment, PaymentMethod, Prisma } from "@shared/generated/prisma";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { CreatePaymentIntentInput, PaymentFailureCode, PublicPaymentIntentDTO } from "../types/payment.types";
import { SupportedCountry } from "@shared/domain/country/country.config";
import { StripeService } from "src/gateway/stripe.service";
import { Stripe } from "stripe/cjs/stripe.core";
export declare class PaymentService {
    private shardRouter;
    private redis;
    private kafka;
    private stripeService;
    private static readonly FEE_PERCENTAGE;
    private static readonly FEE_FIXED;
    private static readonly INTENT_EXPIRY_MINUTES;
    private cacheService;
    private actorService;
    constructor(shardRouter: ShardRouter, redis: RedisClient, kafka: KafkaProducer, stripeService: StripeService);
    private getMerchantCurrency;
    /** get balance for specific environment */
    private getBalanceField;
    /**
     * Link device to actor - optimized with batching and caching
     */
    private linkDeviceToActor;
    /**
     * Update device confidence asynchronously
     */
    private updateDeviceConfidenceAsync;
    createPaymentIntent(input: CreatePaymentIntentInput, environment: Environment): Promise<{
        id: string;
        amount: Prisma.Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        status: import("@shared/generated/prisma").$Enums.PaymentIntentStatus;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        riskAnalysis: {
            score: number;
            level: "LOW" | "MEDIUM" | "HIGH";
            recommendation: "APPROVE";
            signals: never[];
        };
        expiresAt: Date;
    }>;
    createPaymentIntentScoped(db: any, input: CreatePaymentIntentInput, environment: Environment, merchantUserId: string): Promise<{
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
    }>;
    private quickRiskEstimate;
    private runBackgroundPostCreate;
    confirmPaymentIntent(paymentIntentId: string, pathEnvironment: "test" | "live"): Promise<{
        id: string;
        status: "PROCESSING";
        confirmedAt: Date;
        environment: import("@shared/generated/prisma").$Enums.Environment;
    }>;
    cancelPaymentIntent(paymentIntentId: string, pathEnvironment: "test" | "live"): Promise<{
        status: "CANCELLED";
    }>;
    processPayment(input: {
        paymentIntentId: string;
        paymentMethod: PaymentMethod;
        cardToken?: string;
        cardLast4?: string;
        cardBrand?: string;
        senderBankName?: string;
        senderAccountLast4?: string;
        ipAddress?: string;
        userAgent?: string;
        simulation?: {
            outcome?: "success" | "fail";
            failureCode?: PaymentFailureCode;
        };
        deviceFingerprint?: string;
        stripePaymentMethodId?: string;
        offSession?: boolean;
    }, pathEnvironment: "test" | "live"): Promise<any>;
    private publishPaymentEventAsync;
    /** Finalizes a payment intent that has a definitive gateway outcome —
     *  called synchronously for the no-3DS-challenge path, and from the
     *  Stripe webhook for the async 3DS-completed path. Safe to call twice:
     *  the conditional updateMany means a second call is a no-op. */
    private finalizePaymentOutcome;
    /** Called from PaymentController's webhook route on payment_intent.succeeded
     *  / payment_intent.payment_failed. Handles the case where a 3DS challenge
     *  completed after processPayment already returned requires_action. */
    handleStripeWebhookEvent(event: Stripe.Event): Promise<void>;
    getPublicPaymentIntent(id: string, pathEnvironment: "test" | "live"): Promise<PublicPaymentIntentDTO | null>;
    protected static simulatePaymentGateway(amount: number, method: PaymentMethod, options?: {
        forceOutcome?: "success" | "fail";
        forceFailureCode?: PaymentFailureCode;
    }, riskScore?: number): Promise<{
        success: boolean;
        failureReason?: string;
        failureCode?: PaymentFailureCode;
    }>;
    private isPrivateOrLoopback;
    private getCachedCountryFromIP;
    protected static getCountryFromIP(ip?: string): Promise<SupportedCountry | undefined>;
}
