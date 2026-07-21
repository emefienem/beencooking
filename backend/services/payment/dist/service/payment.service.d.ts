import { Environment, PaymentMethod, Prisma } from "@shared/generated/prisma";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { CreatePaymentIntentInput, PaymentFailureCode, PublicPaymentIntentDTO } from "../types/payment.types";
import { SupportedCountry } from "@shared/domain/country/country.config";
export declare class PaymentService {
    private shardRouter;
    private redis;
    private kafka;
    private static readonly FEE_PERCENTAGE;
    private static readonly FEE_FIXED;
    private static readonly INTENT_EXPIRY_MINUTES;
    private cacheService;
    private actorService;
    constructor(shardRouter: ShardRouter, redis: RedisClient, kafka: KafkaProducer);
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
    }, pathEnvironment: "test" | "live"): Promise<{
        failureReason: any;
        failureCode: any;
        transactionId: `${string}-${string}-${string}-${string}-${string}`;
        status: "SUCCEEDED" | "FAILED";
        environment: any;
        amount: number;
        fee: number;
        netAmount: number;
        intelligence: {
            risk: {
                score: number;
                level: import("@shared/generated/prisma").$Enums.RiskLevel;
                recommendation: "APPROVE" | "REVIEW" | "DECLINE";
                signals: import("../risk/risk.types").RiskSignal[];
                summary: {
                    total_signals: number;
                    critical_signals: number;
                    high_signals: number;
                };
                rulesTriggered: string[];
            };
        };
    }>;
    private publishPaymentEventAsync;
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
