import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { BillingInterval, Currency, Environment, SubscriptionPlanStatus } from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
export declare class SubscriptionPlanService {
    private shardRouter;
    private redis;
    private cacheService;
    constructor(shardRouter: ShardRouter, redis: RedisClient);
    private resolveMerchantUserId;
    createPlan(input: {
        merchantId: string;
        name: string;
        description?: string;
        amount: number;
        currency: Currency;
        interval: BillingInterval;
        environment: Environment;
        trialPeriodDays?: number;
        setupFee?: number;
        features?: string[];
        metadata?: Record<string, any>;
    }): Promise<{
        id: string;
        amount: Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        interval: import("@shared/generated/prisma").$Enums.BillingInterval;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.SubscriptionPlanStatus;
        metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        createdAt: Date;
        updatedAt: Date;
        merchantId: string;
        name: string;
        description: string | null;
        setupFee: Decimal | null;
        trialPeriodDays: number | null;
        features: string[];
        maxSubscribers: number | null;
        maxAmount: Decimal | null;
        webhookUrl: string | null;
        webhookEvents: string[];
    }>;
    getPlans(merchantId: string, environment: Environment, includeInactive?: boolean): Promise<({
        _count: {
            subscriptions: number;
        };
    } & {
        id: string;
        amount: Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        interval: import("@shared/generated/prisma").$Enums.BillingInterval;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.SubscriptionPlanStatus;
        metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        createdAt: Date;
        updatedAt: Date;
        merchantId: string;
        name: string;
        description: string | null;
        setupFee: Decimal | null;
        trialPeriodDays: number | null;
        features: string[];
        maxSubscribers: number | null;
        maxAmount: Decimal | null;
        webhookUrl: string | null;
        webhookEvents: string[];
    })[]>;
    updatePlan(planId: string, merchantId: string, environment: Environment, input: Partial<{
        name: string;
        description: string;
        amount: number;
        interval: BillingInterval;
        trialPeriodDays: number;
        status: SubscriptionPlanStatus;
        features: string[];
    }>): Promise<{
        id: string;
        amount: Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        interval: import("@shared/generated/prisma").$Enums.BillingInterval;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.SubscriptionPlanStatus;
        metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        createdAt: Date;
        updatedAt: Date;
        merchantId: string;
        name: string;
        description: string | null;
        setupFee: Decimal | null;
        trialPeriodDays: number | null;
        features: string[];
        maxSubscribers: number | null;
        maxAmount: Decimal | null;
        webhookUrl: string | null;
        webhookEvents: string[];
    }>;
}
