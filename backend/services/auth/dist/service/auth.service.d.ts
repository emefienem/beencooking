import { KafkaProducer } from "../kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { LoginInput, RegisterInput, TokenPayload } from "../types/auth.types";
export declare class AuthService {
    private kafka;
    private redisClient;
    private shardRouter;
    private static readonly ACCESS_TOKEN_EXPIRY;
    private static readonly REFRESH_TOKEN_EXPIRY_DAYS;
    private static readonly RESET_TOKEN_EXPIRY;
    private static readonly JWT_SECRET;
    constructor(kafka: KafkaProducer, redisClient: RedisClient, shardRouter: ShardRouter);
    enterDemo(correlationId: string, ipAddress?: string, userAgent?: string): Promise<{
        accessToken: string;
        refreshToken: string;
        user: {
            userId: `${string}-${string}-${string}-${string}-${string}`;
            email: string;
            role: string;
            isDemo: boolean;
        };
        redirectUrl: string;
        isDemo: boolean;
        environment: "TEST";
        demoExpiresAt: string;
    }>;
    register(input: RegisterInput, correlationId: string): Promise<{
        userId: `${string}-${string}-${string}-${string}-${string}`;
        email: string;
        role: import("@shared/generated/prisma").$Enums.UserRole;
        country: import("@shared/domain/country/country.config").SupportedCountry;
        currency: import("@shared/domain/country/country.config").Currency;
    }>;
    login(input: LoginInput, correlationId: string, ipAddress?: string, userAgent?: string): Promise<{
        requires2FA: boolean;
        userId: string;
        accessToken?: undefined;
        refreshToken?: undefined;
        user?: undefined;
    } | {
        accessToken: string;
        refreshToken: string;
        user: {
            id: string;
            email: string;
            role: import("@shared/generated/prisma").$Enums.UserRole;
            merchant: {
                businessName: string;
                businessType: string | null;
                id: string;
                isDemo: boolean;
                createdAt: Date;
                updatedAt: Date;
                userId: string;
                businessCountry: import("@shared/generated/prisma").$Enums.SupportedCountry;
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
                liveBalance: import("@shared/generated/prisma/runtime/library").Decimal;
                testBalance: import("@shared/generated/prisma/runtime/library").Decimal;
                heldBalance: import("@shared/generated/prisma/runtime/library").Decimal;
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
                withdrawThreshold: import("@shared/generated/prisma/runtime/library").Decimal | null;
                displayName: string | null;
                logoUrl: string | null;
                brandColor: string | null;
                supportEmail: string | null;
                providerRoutingMode: import("@shared/generated/prisma").$Enums.RoutingMode;
                preferredProvider: import("@shared/generated/prisma").$Enums.PaymentProvider | null;
                enabledProviders: import("@shared/generated/prisma").$Enums.PaymentProvider[];
                stripeConnectedAccountId: string | null;
                stripeOnboardingStatus: import("@shared/generated/prisma").$Enums.StripeOnboardingStatus;
                stripeChargesEnabled: boolean;
                stripePayoutsEnabled: boolean;
                stripeTransfersEnabled: boolean;
                stripeDetailsSubmitted: boolean;
                stripeRequirementsDue: import("@shared/generated/prisma/runtime/library").JsonValue | null;
                stripeRequirementsEventuallyDue: import("@shared/generated/prisma/runtime/library").JsonValue | null;
                stripeRequirementsErrors: import("@shared/generated/prisma/runtime/library").JsonValue | null;
                stripeDisabledReason: string | null;
                adyenMerchantAccount: string | null;
                payoutBankLast4: string | null;
                payoutBankName: string | null;
            } | null;
            customer: {
                email: string | null;
                firstName: string | null;
                lastName: string | null;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                userId: string;
                phone: string | null;
                linkedPaymentActorId: string | null;
            } | null;
        };
        requires2FA?: undefined;
        userId?: undefined;
    }>;
    refreshToken(refreshToken: string, correlationId: string): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    requestPasswordReset(email: string, correlationId: string): Promise<{
        success: boolean;
        token?: undefined;
    } | {
        success: boolean;
        token: string;
    }>;
    resetPassword(token: string, newPassword: string, correlationId: string): Promise<{
        success: boolean;
    }>;
    setup2FA(userId: string, correlationId: string): Promise<{
        secret: string;
        qrCode: string | undefined;
    }>;
    enable2FA(userId: string, token: string, correlationId: string): Promise<{
        success: boolean;
    }>;
    disable2FA(userId: string, token: string, correlationId: string): Promise<{
        success: boolean;
    }>;
    logout(refreshToken: string, correlationId: string): Promise<void>;
    logoutAllDevices(userId: string): Promise<void>;
    getUserDevices(userId: string): Promise<{
        id: string;
        createdAt: Date;
        userId: string;
        deviceName: string;
        deviceType: string;
        fingerprint: string;
        lastUsedAt: Date;
        isTrusted: boolean;
    }[]>;
    trustDevice(userId: string, deviceId: string): Promise<{
        success: boolean;
    }>;
    removeDevice(userId: string, deviceId: string): Promise<{
        success: boolean;
    }>;
    private seedDemoMerchant;
    static verifyAccessToken(token: string): TokenPayload;
    private generateAccessToken;
}
