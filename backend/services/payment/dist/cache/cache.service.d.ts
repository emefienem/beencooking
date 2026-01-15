import { MerchantTier } from "../../../../shared/src/generated/prisma";
import { TierLimit } from "../types/payment.types";
import { RedisClient } from "../../../../shared/src/database/redis";
import { VelocityLimit } from "@shared/types/index.types";
export declare class CacheService {
    private redis;
    constructor(redis: RedisClient);
    private tierKey;
    private velocityKey;
    private limitedModeKey;
    getTierLimit(tier: MerchantTier): Promise<TierLimit>;
    getVelocityLimit(tier: MerchantTier): Promise<VelocityLimit>;
    getLimitedModeLimits(): Promise<{
        maxAmount: number;
        dailyVolume: number;
        dailyCount: number;
    }>;
    clearTierCache(tier: MerchantTier): Promise<void>;
}
