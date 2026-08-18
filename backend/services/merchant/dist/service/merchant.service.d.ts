import { Currency, SupportedCountry } from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { CacheService } from "@shared/database/cache-service";
import { RedisClient } from "@shared/database/redis";
export interface UpdateBrandingInput {
    displayName?: string;
    logoUrl?: string;
    brandColor?: string;
    supportEmail?: string;
}
export interface ConnectBankAccountInput {
    accountHolderName: string;
    iban: string;
    bankName?: string;
    country: SupportedCountry;
    currency: Currency;
}
export declare class MerchantService {
    private shardRouter;
    private cacheService;
    private redis;
    constructor(shardRouter: ShardRouter, cacheService: CacheService, redis: RedisClient);
    updateMerchant(userId: string, merchantId: string, data: any): Promise<{
        id: string;
        userId: string;
        createdAt: Date;
        updatedAt: Date;
        kycStatus: import("@shared/generated/prisma").$Enums.KYCStatus;
        isVerified: boolean;
        verifiedAt: Date | null;
        stripeConnectedAccountId: string | null;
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
        liveBalance: Decimal;
        testBalance: Decimal;
        heldBalance: Decimal;
        liveCurrency: import("@shared/generated/prisma").$Enums.Currency;
        testCurrency: import("@shared/generated/prisma").$Enums.Currency;
        tier: import("@shared/generated/prisma").$Enums.MerchantTier;
        previousTier: import("@shared/generated/prisma").$Enums.MerchantTier | null;
        flaggedReason: string | null;
        flaggedBy: string | null;
        flaggedAt: Date | null;
        payoutsHeld: boolean;
        payoutsHeldAt: Date | null;
        payoutsHeldBy: string | null;
        payoutsHeldReason: string | null;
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
    }>;
    updateMerchantTier(userId: string, merchantId: string): Promise<void>;
    pauseWebhooks(userId: string, merchantId: string, reason: string): Promise<number>;
    invalidateMerchantCache(merchantId: string): Promise<void>;
    /** TODO: create a payout/withdrawal execution code then add this:
     if (merchant.payoutsHeld) {
    throw new Error(`Payouts are held for this merchant: ${merchant.payoutsHeldReason}`);
  }
     */
    private isValidHexColor;
    private isValidEmail;
    getBranding(userId: string, merchantId: string): Promise<{
        displayName: string | null;
        logoUrl: string | null;
        brandColor: string | null;
        supportEmail: string | null;
    }>;
    updateBranding(userId: string, merchantId: string, data: UpdateBrandingInput): Promise<{
        id: string;
        displayName: string | null;
        logoUrl: string | null;
        brandColor: string | null;
        supportEmail: string | null;
    }>;
}
