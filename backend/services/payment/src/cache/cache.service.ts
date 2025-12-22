// backend/services/payment/src/cache/cache.service.ts
import {
  MerchantTier,
  PrismaClient,
} from "../../../../shared/src/generated/prisma";
import { TierLimit } from "../types/payment.types";
import { RedisClient } from "../../../../shared/src/database/redis";
import { VelocityLimit } from "../../../merchant/src/types/merchant.types";
import { Decimal } from "@shared/generated/prisma/runtime/library";

const prisma = new PrismaClient();
export class CacheService {
  constructor(private redis: RedisClient) {}

  private tierKey(tier: MerchantTier) {
    return `merchant:tier:${tier}`;
  }

  private velocityKey(tier: MerchantTier) {
    return `merchant:velocity:${tier}`;
  }

  private limitedModeKey() {
    return `merchant:limitedMode`;
  }

  async getTierLimit(tier: MerchantTier): Promise<TierLimit> {
    const cached = await this.redis.getCache<TierLimit>(this.tierKey(tier));
    if (cached) {
      return {
        maxAmount: new Decimal(cached.maxAmount),
      };
    }

    const record = await prisma.merchantLimit.findFirst({ where: { tier } });
    if (!record) throw new Error(`Tier limit missing for ${tier}`);

    const limit: TierLimit = { maxAmount: record.maxAmount };
    await this.redis.cache(this.tierKey(tier), limit, 3600);
    return limit;
  }

  async getVelocityLimit(tier: MerchantTier): Promise<VelocityLimit> {
    const cached = await this.redis.getCache<VelocityLimit>(
      this.velocityKey(tier)
    );
    if (cached) {
      return {
        maxDailyVolume: new Decimal(cached.maxDailyVolume),
        maxMonthlyVolume: new Decimal(cached.maxMonthlyVolume),
        maxDailyCount: cached.maxDailyCount,
        maxMonthlyCount: cached.maxMonthlyCount,
      };
    }

    const record = await prisma.merchantVelocityLimit.findFirst({
      where: { tier },
    });
    if (!record) throw new Error(`Velocity limit missing for ${tier}`);

    const limit: VelocityLimit = {
      maxDailyVolume: record.maxDailyVolume,
      maxMonthlyVolume: record.maxMonthlyVolume,
      maxDailyCount: record.maxDailyCount,
      maxMonthlyCount: record.maxMonthlyCount,
    };

    await this.redis.cache(this.velocityKey(tier), limit, 3600);
    return limit;
  }

  async getLimitedModeLimits() {
    const cached = await this.redis.getCache<{
      maxAmount: number;
      dailyVolume: number;
      dailyCount: number;
    }>(this.limitedModeKey());
    if (cached) return cached;

    // Load from DB or hardcode for now
    // Example: you can create a `merchantLimitedMode` table in the future
    const limits = {
      maxAmount: 1000, // transaction amount limit
      dailyVolume: 5000, // total allowed volume per day
      dailyCount: 50, // total allowed transactions per day
    };

    await this.redis.cache(this.limitedModeKey(), limits, 3600);
    return limits;
  }

  async clearTierCache(tier: MerchantTier) {
    await this.redis.invalidateCache(`merchant:tier:${tier}`);
    await this.redis.invalidateCache(`merchant:velocity:${tier}`);
  }
}
