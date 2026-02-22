import { Environment, PaymentMethod, Prisma } from "@shared/generated/prisma";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { CreateDisputeInput, CreatePaymentIntentInput, PaymentFailureCode, PublicPaymentIntentDTO, RefundPaymentInput } from "../types/payment.types";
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
    /**
     * Helper: Find merchant's userId by searching all the shards
     */
    private findMerchantUserId;
    private getMerchantCurrency;
    /** get balance for specific environment */
    private getBalanceField;
    private linkDeviceToActor;
    createPaymentIntent(input: CreatePaymentIntentInput, environment: Environment): Promise<{
        id: string;
        amount: Prisma.Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        status: import("@shared/generated/prisma").$Enums.PaymentIntentStatus;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        riskAnalysis: {
            score: number;
            level: import("@shared/generated/prisma").$Enums.RiskLevel;
            recommendation: "REVIEW" | "APPROVE" | "DECLINE";
            signals: import("../risk/risk.types").RiskSignal[];
        };
        expiresAt: Date;
    }>;
    confirmPaymentIntent(paymentIntentId: string, pathEnvironment: "test" | "live"): Promise<{
        id: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.PaymentIntentStatus;
        confirmedAt: Date | null;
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
        environment: import("@shared/generated/prisma").$Enums.Environment;
        amount: number;
        fee: number;
        netAmount: number;
    }>;
    recoverPaymentIntent(paymentIntentId: string, pathEnvironment: "test" | "live"): Promise<{
        status: import("@shared/generated/prisma").$Enums.PaymentIntentStatus;
    }>;
    getPublicPaymentIntent(id: string, pathEnvironment: "test" | "live"): Promise<PublicPaymentIntentDTO | null>;
    createRefund(input: RefundPaymentInput, pathEnvironment: "test" | "live"): Promise<{
        refund: {
            id: string;
            amount: Prisma.Decimal;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.RefundStatus;
            createdAt: Date;
            merchantId: string;
            transactionId: string;
            processedAt: Date | null;
            reason: string;
            notes: string | null;
        };
        refundAmount: number;
    }>;
    getRefunds(merchantId: string, userId: string, pathEnvironment: "test" | "live", filters?: {
        status?: string;
        transactionId?: string;
        startDate?: string;
        endDate?: string;
        limit?: number;
        offset?: number;
    }): Promise<{
        refunds: {
            id: string;
            transactionId: string;
            amount: number;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            status: import("@shared/generated/prisma").$Enums.RefundStatus;
            reason: string;
            notes: string | null;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            createdAt: Date;
            processedAt: Date | null;
            transaction: {
                id: string;
                amount: number;
                status: import("@shared/generated/prisma").$Enums.TransactionStatus;
            };
        }[];
        total: number;
        limit: number;
        offset: number;
    }>;
    getRefundById(refundId: string, merchantId: string, userId: string, pathEnvironment: "test" | "live"): Promise<{
        id: string;
        transactionId: string;
        amount: number;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        status: import("@shared/generated/prisma").$Enums.RefundStatus;
        reason: string;
        notes: string | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        createdAt: Date;
        processedAt: Date | null;
        transaction: {
            id: string;
            amount: number;
            status: import("@shared/generated/prisma").$Enums.TransactionStatus;
            paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
            createdAt: Date;
        };
    }>;
    createDispute(input: CreateDisputeInput, pathEnvironment: "test" | "live"): Promise<{
        data: {
            id: string;
            amount: Prisma.Decimal;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            createdAt: Date;
            merchantId: string;
            transactionId: string;
            reason: string;
            resolvedAt: Date | null;
        };
        message: string;
    }>;
    resolveDispute(disputeId: string, outcome: "WON" | "LOST", pathEnvironment: "test" | "live"): Promise<{
        data: {
            id: string;
            amount: Prisma.Decimal;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            createdAt: Date;
            merchantId: string;
            transactionId: string;
            reason: string;
            resolvedAt: Date | null;
        };
        message: string;
    }>;
    getDisputes(merchantId: string, pathEnvironment: "test" | "live", status?: "OPEN" | "WON" | "LOST"): Promise<({
        merchant: {
            id: string;
            createdAt: Date;
            userId: string;
            businessName: string;
            businessCountry: import("@shared/generated/prisma").$Enums.SupportedCountry;
            businessType: string | null;
            businessEmail: string | null;
            businessPhone: string | null;
            limitedLive: boolean;
            isSuspended: boolean;
            suspendedAt: Date | null;
            suspendedReason: string | null;
            webhookUrlTest: string | null;
            webhookUrlLive: string | null;
            webhookSecretTest: string | null;
            webhookSecretLive: string | null;
            webhookEvents: string[];
            webhookVerifiedTest: boolean;
            webhookVerifiedLive: boolean;
            webhooksPaused: boolean;
            webhooksPausedAt: Date | null;
            webhooksPausedBy: string | null;
            verificationTokenTest: string | null;
            verificationExpiresAtTest: Date | null;
            verificationTokenLive: string | null;
            verificationExpiresAtLive: Date | null;
            liveBalance: Prisma.Decimal;
            testBalance: Prisma.Decimal;
            heldBalance: Prisma.Decimal;
            liveCurrency: import("@shared/generated/prisma").$Enums.Currency;
            testCurrency: import("@shared/generated/prisma").$Enums.Currency;
            kycStatus: import("@shared/generated/prisma").$Enums.KYCStatus;
            verifiedAt: Date | null;
            tier: import("@shared/generated/prisma").$Enums.MerchantTier;
            isVerified: boolean;
            autoWithdraw: boolean;
            withdrawThreshold: Prisma.Decimal | null;
            updatedAt: Date;
        };
        transaction: {
            id: string;
            amount: Prisma.Decimal;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            metadata: Prisma.JsonValue | null;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.TransactionStatus;
            paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
            createdAt: Date;
            riskScore: number | null;
            merchantId: string;
            paymentActorId: string | null;
            paymentIntentId: string;
            ipAddress: string | null;
            userAgent: string | null;
            riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel | null;
            fee: Prisma.Decimal;
            netAmount: Prisma.Decimal;
            refundedAmount: Prisma.Decimal;
            originalAmount: Prisma.Decimal | null;
            originalCurrency: import("@shared/generated/prisma").$Enums.Currency | null;
            exchangeRate: Prisma.Decimal | null;
            cardLast4: string | null;
            cardBrand: string | null;
            cardToken: string | null;
            senderBankName: string | null;
            senderAccountMasked: string | null;
            isFraud: boolean | null;
            fraudLabeledAt: Date | null;
            fraudLabeledBy: string | null;
            failureReason: string | null;
            failureCode: string | null;
            processedAt: Date | null;
        };
    } & {
        id: string;
        amount: Prisma.Decimal;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.DisputeStatus;
        createdAt: Date;
        merchantId: string;
        transactionId: string;
        reason: string;
        resolvedAt: Date | null;
    })[] | null>;
    protected static simulatePaymentGateway(amount: number, method: PaymentMethod, options?: {
        forceOutcome?: "success" | "fail";
        forceFailureCode?: PaymentFailureCode;
    }, riskScore?: number): Promise<{
        success: boolean;
        failureReason?: string;
        failureCode?: PaymentFailureCode;
    }>;
    protected static getCountryFromIP(ip?: string): Promise<SupportedCountry | undefined>;
}
