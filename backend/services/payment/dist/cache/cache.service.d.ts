import { Environment, KYCStatus, MerchantTier } from "../../../../shared/src/generated/prisma";
import { TierLimit } from "../types/payment.types";
import { RedisClient } from "../../../../shared/src/database/redis";
import { VelocityLimit } from "@shared/types/index.types";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { VelocityStats } from "./velocity-check";
export interface CachedMerchant {
    id: string;
    userId: string;
    businessName: string;
    tier: MerchantTier;
    isVerified: boolean;
    liveCurrency: string;
    testCurrency: string;
    liveBalance: Decimal;
    testBalance: Decimal;
    mode: string;
    kycStatus: KYCStatus;
}
export declare class CacheService {
    private redis;
    private shardRouter;
    constructor(redis: RedisClient, shardRouter: ShardRouter);
    private tierKey;
    private velocityKey;
    private limitedModeKey;
    private merchantKey;
    private merchantUserIdKey;
    private actorKey;
    private actorByIdKey;
    /**
     * Get merchant with caching
     */
    getMerchant(merchantId: string): Promise<CachedMerchant | null>;
    /**
     * Get merchant userId only (faster)
     */
    getMerchantUserId(merchantId: string): Promise<string | null>;
    /**
     * Invalidate merchant cache
     */
    invalidateMerchantCache(merchantId: string): Promise<void>;
    /**
     * Get actor with caching
     */
    getActor(identifiers: {
        bankAccountHash?: string;
        deviceFingerprint?: string;
        ipAddress?: string;
    }, shardingKey: string): Promise<{
        id: string;
        isNew: boolean;
        actor?: any;
    } | null>;
    /**
     * Get actor by ID with caching
     */
    getActorById(actorId: string, shardingKey: string): Promise<any | null>;
    /**
     * Cache actor after creation/find
     */
    cacheActor(actor: any, identifiers: {
        bankAccountHash?: string;
        deviceFingerprint?: string;
        ipAddress?: string;
    }): Promise<void>;
    /**
     * Invalidate actor cache
     */
    invalidateActorCache(actorId: string): Promise<void>;
    getTierLimit(tier: MerchantTier): Promise<TierLimit>;
    getVelocityLimit(tier: MerchantTier): Promise<VelocityLimit>;
    getLimitedModeLimits(): Promise<{
        maxAmount: number;
        dailyVolume: number;
        dailyCount: number;
    }>;
    private velocityStatsKey;
    getCachedVelocityStats(merchantId: string, environment: Environment, compute: () => Promise<VelocityStats>): Promise<VelocityStats>;
    clearTierCache(tier: MerchantTier): Promise<void>;
}
