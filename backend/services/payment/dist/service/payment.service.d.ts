import { Environment, PaymentMethod, Prisma, RoutingMode } from "@shared/generated/prisma";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { CreatePaymentIntentInput, PaymentFailureCode, PublicPaymentIntentDTO } from "../types/payment.types";
import { SupportedCountry } from "@shared/domain/country/country.config";
import { StripeService } from "@shared/domain/payments/stripe.service";
import { Stripe } from "stripe/cjs/stripe.core";
import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
import { ProductService } from "./product.service";
import { PaymentProvider } from "@shared/generated/prisma";
import { PaymentProviderRegistry } from "@shared/domain/payments/providers/payment-provider.registry";
export declare class PaymentService {
    private shardRouter;
    private redis;
    private kafka;
    private stripeService;
    private eventService;
    private productService;
    private providerRegistry;
    private static readonly FEE_PERCENTAGE;
    private static readonly FEE_FIXED;
    private static readonly INTENT_EXPIRY_MINUTES;
    private cacheService;
    private actorService;
    constructor(shardRouter: ShardRouter, redis: RedisClient, kafka: KafkaProducer, stripeService: StripeService, eventService: PaymentEventService, productService: ProductService, providerRegistry: PaymentProviderRegistry);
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
        provider?: PaymentProvider;
        stripePaymentMethodId?: string;
        adyenPaymentMethod?: Record<string, any>;
        deviceFingerprint?: string;
        offSession?: boolean;
    }, pathEnvironment: "test" | "live"): Promise<any>;
    private publishPaymentEventAsync;
    private finalizePaymentOutcome;
    /**
     * emergency path for the cancel-race described above. There is
     * deliberately no Transaction/Refund row created here — the normal
     * ledger flow requires a Transaction to anchor a Refund to, and creating
     * one retroactively would misrepresent when the payment actually
     * happened relative to when we told the customer it was canceled. This
     * refunds the money and creates a loud audit trail instead. If you need
     * full financial reconciliation for this specific edge case (as opposed
     * to just "money didn't get stuck"), that likely wants a dedicated
     * "orphaned payment" table — not built here, since it's a real design
     * decision about how you want to represent this in your ledger, not
     * something to invent silently.
     */
    private handleLateAdyenAuthorisationAfterCancellation;
    handleAdyenAuthorisationWebhook(params: {
        merchantReference: string;
        pspReference: string;
        success: boolean;
        refusalReason?: string;
        adyenEventId: string;
    }): Promise<void>;
    handleStripeWebhookEvent(event: Stripe.Event): Promise<void>;
    updateProviderSettings(merchantId: string, merchantUserId: string, input: {
        providerRoutingMode?: RoutingMode;
        preferredProvider?: PaymentProvider | null;
        enabledProviders?: PaymentProvider[];
    }): Promise<{
        providerRoutingMode: import("@shared/generated/prisma").$Enums.RoutingMode;
        preferredProvider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
        enabledProviders: import("@shared/generated/prisma").$Enums.PaymentProvider[];
        adyenMerchantAccount: string | null;
    }>;
    getProviderSettings(merchantId: string, merchantUserId: string): Promise<{
        availableProviders: ("STRIPE" | "ADYEN")[];
        providerRoutingMode: import("@shared/generated/prisma").$Enums.RoutingMode;
        preferredProvider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
        enabledProviders: import("@shared/generated/prisma").$Enums.PaymentProvider[];
        adyenMerchantAccount: string | null;
    }>;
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
