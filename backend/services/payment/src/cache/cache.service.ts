// backend/services/payment/src/cache/cache.service.ts
import {
  Environment,
  KYCStatus,
  MerchantTier,
} from "../../../../shared/src/generated/prisma";
import { TierLimit } from "../types/payment.types";
import { RedisClient } from "../../../../shared/src/database/redis";
import { VelocityLimit } from "@shared/types/index.types";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { EnvironmentResolver } from "@shared/domain/environment/environment.resolver";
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

export class CacheService {
  constructor(
    private redis: RedisClient,
    private shardRouter: ShardRouter,
  ) {}

  private tierKey(tier: MerchantTier) {
    return `merchant:tier:${tier}`;
  }

  private velocityKey(tier: MerchantTier) {
    return `merchant:velocity:${tier}`;
  }

  private limitedModeKey() {
    return `merchant:limitedMode`;
  }

  private merchantKey(merchantId: string) {
    return `merchant:${merchantId}`;
  }

  private merchantUserIdKey(merchantId: string) {
    return `merchant:userId:${merchantId}`;
  }

  private actorKey(identifiers: {
    bankAccountHash?: string;
    deviceFingerprint?: string;
    ipAddress?: string;
  }) {
    // Create a composite key for actor lookup
    const parts = [];
    if (identifiers.bankAccountHash)
      parts.push(`bank:${identifiers.bankAccountHash}`);
    if (identifiers.deviceFingerprint)
      parts.push(`device:${identifiers.deviceFingerprint}`);
    if (identifiers.ipAddress) parts.push(`ip:${identifiers.ipAddress}`);
    return `actor:${parts.join(":")}`;
  }

  private actorByIdKey(actorId: string) {
    return `actor:id:${actorId}`;
  }

  /**
   * Get merchant with caching
   */
  async getMerchant(merchantId: string): Promise<CachedMerchant | null> {
    const cached = await this.redis.getCache<CachedMerchant>(
      this.merchantKey(merchantId),
    );
    if (cached) {
      Logger.debug("Merchant cache hit", { merchantId });
      return cached;
    }

    Logger.debug("Merchant cache miss, fetching from DB", { merchantId });

    const merchant = await this.shardRouter.executeScoped(
      merchantId,
      async (db) => {
        return db.merchant.findUnique({
          where: { id: merchantId },
        });
      },
    );

    if (!merchant) return null;

    const cachedMerchant: CachedMerchant = {
      ...merchant,
      mode: EnvironmentResolver.resolve(merchant),
    };

    // Cache for 5 minutes (shorter for balance, longer for static data)
    await this.redis.cache(this.merchantKey(merchantId), cachedMerchant, 300);

    // Also cache userId separately for faster lookups
    await this.redis.cache(
      this.merchantUserIdKey(merchantId),
      merchant.userId,
      300,
    );

    return cachedMerchant;
  }

  /**
   * Get merchant userId only (faster)
   */
  async getMerchantUserId(merchantId: string): Promise<string | null> {
    // Try userId cache first
    const cachedUserId = await this.redis.getCache<string>(
      this.merchantUserIdKey(merchantId),
    );
    if (cachedUserId) {
      Logger.debug("Merchant userId cache hit", { merchantId });
      return cachedUserId;
    }

    // Fall back to full merchant cache
    const merchant = await this.getMerchant(merchantId);
    if (merchant) {
      return merchant.userId;
    }

    return null;
  }

  /**
   * Invalidate merchant cache
   */
  async invalidateMerchantCache(merchantId: string): Promise<void> {
    await this.redis.invalidateCache(this.merchantKey(merchantId));
    await this.redis.invalidateCache(this.merchantUserIdKey(merchantId));
    Logger.debug("Invalidated merchant cache", { merchantId });
  }

  /**
   * Get actor with caching
   */
  async getActor(
    identifiers: {
      bankAccountHash?: string;
      deviceFingerprint?: string;
      ipAddress?: string;
    },
    shardingKey: string,
  ): Promise<{ id: string; isNew: boolean; actor?: any } | null> {
    const cacheKey = this.actorKey(identifiers);
    const cached = await this.redis.getCache<{
      id: string;
      lastSeenAt: string;
    }>(cacheKey);

    if (cached) {
      Logger.debug("Actor cache hit", { actorId: cached.id });

      // Get full actor data from cache or DB
      const actor = await this.getActorById(cached.id, shardingKey);
      if (actor) {
        return { id: cached.id, isNew: false, actor };
      }
    }

    return null;
  }

  /**
   * Get actor by ID with caching
   */
  async getActorById(
    actorId: string,
    shardingKey: string,
  ): Promise<any | null> {
    const cacheKey = this.actorByIdKey(actorId);
    const cached = await this.redis.getCache<any>(cacheKey);
    if (cached) {
      Logger.debug("Actor by ID cache hit", { actorId });
      return cached;
    }

    const actor = await this.shardRouter.executeScoped(
      shardingKey,
      async (db) => {
        return db.paymentActor.findUnique({
          where: { id: actorId },
        });
      },
    );

    if (actor) {
      // Cache for 1 hour
      await this.redis.cache(cacheKey, actor, 3600);
    }

    return actor;
  }

  /**
   * Cache actor after creation/find
   */
  async cacheActor(
    actor: any,
    identifiers: {
      bankAccountHash?: string;
      deviceFingerprint?: string;
      ipAddress?: string;
    },
  ): Promise<void> {
    // Cache by ID
    await this.redis.cache(this.actorByIdKey(actor.id), actor, 3600);

    // Cache by identifiers
    const cacheKey = this.actorKey(identifiers);
    await this.redis.cache(
      cacheKey,
      { id: actor.id, lastSeenAt: new Date().toISOString() },
      3600,
    );
  }

  /**
   * Invalidate actor cache
   */
  async invalidateActorCache(actorId: string): Promise<void> {
    await this.redis.invalidateCache(this.actorByIdKey(actorId));
    // Can't invalidate by composite key easily, so we'll let it expire naturally
  }

  async getTierLimit(tier: MerchantTier): Promise<TierLimit> {
    const cached = await this.redis.getCache<TierLimit>(this.tierKey(tier));
    if (cached) {
      return { maxAmount: new Decimal(cached.maxAmount) };
    }

    const record = await this.shardRouter.executeGlobal(async (db) => {
      return db.merchantLimit.findFirst({ where: { tier } });
    });
    if (!record) throw new Error(`Tier limit missing for ${tier}`);

    const limit: TierLimit = { maxAmount: record.maxAmount };
    await this.redis.cache(this.tierKey(tier), limit, 3600);
    return limit;
  }

  async getVelocityLimit(tier: MerchantTier): Promise<VelocityLimit> {
    const cached = await this.redis.getCache<VelocityLimit>(
      this.velocityKey(tier),
    );
    if (cached) {
      return {
        maxDailyVolume: new Decimal(cached.maxDailyVolume),
        maxMonthlyVolume: new Decimal(cached.maxMonthlyVolume),
        maxDailyCount: cached.maxDailyCount,
        maxMonthlyCount: cached.maxMonthlyCount,
      };
    }

    const record = await this.shardRouter.executeGlobal(async (db) => {
      return db.merchantVelocityLimit.findFirst({ where: { tier } });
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

    const limits = {
      maxAmount: 1000,
      dailyVolume: 5000,
      dailyCount: 50,
    };

    await this.redis.cache(this.limitedModeKey(), limits, 3600);
    return limits;
  }

  private velocityStatsKey(merchantId: string, environment?: string) {
    return `velocity:stats:${merchantId}:${environment || "all"}`;
  }

  async getCachedVelocityStats(
    merchantId: string,
    environment: Environment,
    compute: () => Promise<VelocityStats>,
  ): Promise<VelocityStats> {
    const key = this.velocityStatsKey(merchantId, environment);
    const cached = await this.redis.getCache<VelocityStats>(key);
    if (cached) return cached;

    const stats = await compute();
    await this.redis.cache(key, stats, 30);
    return stats;
  }

  async clearTierCache(tier: MerchantTier) {
    await this.redis.invalidateCache(`merchant:tier:${tier}`);
    await this.redis.invalidateCache(`merchant:velocity:${tier}`);
  }
}
