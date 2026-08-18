/** backend/services/payment/src/dispute.service.ts */
import Stripe from "stripe";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { CreateDisputeInput } from "../types/payment.types";
import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
export declare class DisputeService {
    private shardRouter;
    private redis;
    private kafka;
    private eventService;
    private cacheService;
    constructor(shardRouter: ShardRouter, redis: RedisClient, kafka: KafkaProducer, eventService: PaymentEventService);
    private getBalanceField;
    /**
     * HTTP-triggered creation. In LIVE, disputes are opened by the customer's
     * bank via Stripe, not by the merchant hitting an endpoint — so this stays
     * TEST-only. See createDisputeFromStripeEvent for the LIVE equivalent.
     */
    createDispute(input: CreateDisputeInput, pathEnvironment: "test" | "live"): Promise<{
        data: {
            id: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            amount: Decimal;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            createdAt: Date;
            transactionId: string;
            reason: string;
            stripeDisputeId: string | null;
            resolvedAt: Date | null;
        };
        message: string;
    }>;
    /** Called from the Stripe webhook on `charge.dispute.created`. */
    createDisputeFromStripeEvent(stripeDispute: Stripe.Dispute): Promise<{
        data: {
            id: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            amount: Decimal;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            createdAt: Date;
            transactionId: string;
            reason: string;
            stripeDisputeId: string | null;
            resolvedAt: Date | null;
        };
        message: string;
    } | undefined>;
    private createDisputeInternal;
    /** HTTP-triggered resolution (TEST — an admin/merchant decides the outcome). */
    resolveDispute(disputeId: string, outcome: "MERCHANT_WON" | "CUSTOMER_WON", pathEnvironment: "test" | "live"): Promise<{
        data: {
            merchant: {
                userId: string;
            };
            transaction: {
                id: string;
                status: import("@shared/generated/prisma").$Enums.TransactionStatus;
                amount: Decimal;
                merchantId: string;
                currency: import("@shared/generated/prisma").$Enums.Currency;
                environment: import("@shared/generated/prisma").$Enums.Environment;
                failureReason: string | null;
                failureCode: string | null;
                metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
                createdAt: Date;
                paymentActorId: string | null;
                paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
                paymentType: import("@shared/generated/prisma").$Enums.PaymentType;
                riskScore: number | null;
                fee: Decimal;
                netAmount: Decimal;
                paymentIntentId: string;
                refundedAmount: Decimal;
                originalAmount: Decimal | null;
                originalCurrency: import("@shared/generated/prisma").$Enums.Currency | null;
                exchangeRate: Decimal | null;
                cardLast4: string | null;
                cardBrand: string | null;
                cardToken: string | null;
                senderBankName: string | null;
                senderAccountMasked: string | null;
                isFraud: boolean | null;
                fraudLabeledAt: Date | null;
                fraudLabeledBy: string | null;
                riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel | null;
                ipAddress: string | null;
                userAgent: string | null;
                processedAt: Date | null;
                stripeChargeId: string | null;
            };
        } & {
            id: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            amount: Decimal;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            createdAt: Date;
            transactionId: string;
            reason: string;
            stripeDisputeId: string | null;
            resolvedAt: Date | null;
        };
        message: string;
        alreadyResolved: true;
    } | {
        data: {
            id: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            amount: Decimal;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            createdAt: Date;
            transactionId: string;
            reason: string;
            stripeDisputeId: string | null;
            resolvedAt: Date | null;
        };
        message: string;
        alreadyResolved: false;
    }>;
    /** Called from the Stripe webhook on `charge.dispute.closed`. */
    resolveDisputeFromStripeEvent(stripeDispute: Stripe.Dispute): Promise<{
        data: {
            merchant: {
                userId: string;
            };
            transaction: {
                id: string;
                status: import("@shared/generated/prisma").$Enums.TransactionStatus;
                amount: Decimal;
                merchantId: string;
                currency: import("@shared/generated/prisma").$Enums.Currency;
                environment: import("@shared/generated/prisma").$Enums.Environment;
                failureReason: string | null;
                failureCode: string | null;
                metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
                createdAt: Date;
                paymentActorId: string | null;
                paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
                paymentType: import("@shared/generated/prisma").$Enums.PaymentType;
                riskScore: number | null;
                fee: Decimal;
                netAmount: Decimal;
                paymentIntentId: string;
                refundedAmount: Decimal;
                originalAmount: Decimal | null;
                originalCurrency: import("@shared/generated/prisma").$Enums.Currency | null;
                exchangeRate: Decimal | null;
                cardLast4: string | null;
                cardBrand: string | null;
                cardToken: string | null;
                senderBankName: string | null;
                senderAccountMasked: string | null;
                isFraud: boolean | null;
                fraudLabeledAt: Date | null;
                fraudLabeledBy: string | null;
                riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel | null;
                ipAddress: string | null;
                userAgent: string | null;
                processedAt: Date | null;
                stripeChargeId: string | null;
            };
        } & {
            id: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            amount: Decimal;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            createdAt: Date;
            transactionId: string;
            reason: string;
            stripeDisputeId: string | null;
            resolvedAt: Date | null;
        };
        message: string;
        alreadyResolved: true;
    } | {
        data: {
            id: string;
            status: import("@shared/generated/prisma").$Enums.DisputeStatus;
            amount: Decimal;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            createdAt: Date;
            transactionId: string;
            reason: string;
            stripeDisputeId: string | null;
            resolvedAt: Date | null;
        };
        message: string;
        alreadyResolved: false;
    } | undefined>;
    private mapStripeDisputeOutcome;
    private resolveDisputeInternal;
    getDisputes(merchantId: string, pathEnvironment: "test" | "live", status?: "OPEN" | "MERCHANT_WON" | "CUSTOMER_WON"): Promise<({
        merchant: {
            id: string;
            stripeConnectedAccountId: string | null;
            createdAt: Date;
            updatedAt: Date;
            webhookEvents: string[];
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
            webhookVerifiedTest: boolean;
            webhookVerifiedLive: boolean;
            webhooksPaused: boolean;
            webhooksPausedAt: Date | null;
            webhooksPausedBy: string | null;
            verificationTokenTest: string | null;
            verificationExpiresAtTest: Date | null;
            verificationTokenLive: string | null;
            verificationExpiresAtLive: Date | null;
            liveBalance: Decimal;
            testBalance: Decimal;
            heldBalance: Decimal;
            liveCurrency: import("@shared/generated/prisma").$Enums.Currency;
            testCurrency: import("@shared/generated/prisma").$Enums.Currency;
            kycStatus: import("@shared/generated/prisma").$Enums.KYCStatus;
            verifiedAt: Date | null;
            tier: import("@shared/generated/prisma").$Enums.MerchantTier;
            previousTier: import("@shared/generated/prisma").$Enums.MerchantTier | null;
            flaggedReason: string | null;
            flaggedBy: string | null;
            flaggedAt: Date | null;
            payoutsHeld: boolean;
            payoutsHeldAt: Date | null;
            payoutsHeldBy: string | null;
            payoutsHeldReason: string | null;
            isVerified: boolean;
            autoWithdraw: boolean;
            withdrawThreshold: Decimal | null;
            displayName: string | null;
            logoUrl: string | null;
            brandColor: string | null;
            supportEmail: string | null;
            stripeOnboardingStatus: import("@shared/generated/prisma").$Enums.StripeOnboardingStatus;
            stripeChargesEnabled: boolean;
            stripePayoutsEnabled: boolean;
            stripeTransfersEnabled: boolean;
            stripeDetailsSubmitted: boolean;
            stripeRequirementsDue: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            stripeRequirementsEventuallyDue: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            stripeRequirementsErrors: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            stripeDisabledReason: string | null;
            payoutBankLast4: string | null;
            payoutBankName: string | null;
        };
        transaction: {
            id: string;
            status: import("@shared/generated/prisma").$Enums.TransactionStatus;
            amount: Decimal;
            merchantId: string;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            failureReason: string | null;
            failureCode: string | null;
            metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
            createdAt: Date;
            paymentActorId: string | null;
            paymentMethod: import("@shared/generated/prisma").$Enums.PaymentMethod;
            paymentType: import("@shared/generated/prisma").$Enums.PaymentType;
            riskScore: number | null;
            fee: Decimal;
            netAmount: Decimal;
            paymentIntentId: string;
            refundedAmount: Decimal;
            originalAmount: Decimal | null;
            originalCurrency: import("@shared/generated/prisma").$Enums.Currency | null;
            exchangeRate: Decimal | null;
            cardLast4: string | null;
            cardBrand: string | null;
            cardToken: string | null;
            senderBankName: string | null;
            senderAccountMasked: string | null;
            isFraud: boolean | null;
            fraudLabeledAt: Date | null;
            fraudLabeledBy: string | null;
            riskLevel: import("@shared/generated/prisma").$Enums.RiskLevel | null;
            ipAddress: string | null;
            userAgent: string | null;
            processedAt: Date | null;
            stripeChargeId: string | null;
        };
    } & {
        id: string;
        status: import("@shared/generated/prisma").$Enums.DisputeStatus;
        amount: Decimal;
        merchantId: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        createdAt: Date;
        transactionId: string;
        reason: string;
        stripeDisputeId: string | null;
        resolvedAt: Date | null;
    })[] | null>;
}
