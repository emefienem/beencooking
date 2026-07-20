"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CacheService = void 0;
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
const environment_resolver_1 = require("@shared/domain/environment/environment.resolver");
class CacheService {
    constructor(redis, shardRouter) {
        this.redis = redis;
        this.shardRouter = shardRouter;
    }
    tierKey(tier) {
        return `merchant:tier:${tier}`;
    }
    velocityKey(tier) {
        return `merchant:velocity:${tier}`;
    }
    limitedModeKey() {
        return `merchant:limitedMode`;
    }
    merchantKey(merchantId) {
        return `merchant:${merchantId}`;
    }
    merchantUserIdKey(merchantId) {
        return `merchant:userId:${merchantId}`;
    }
    actorKey(identifiers) {
        // Create a composite key for actor lookup
        const parts = [];
        if (identifiers.bankAccountHash)
            parts.push(`bank:${identifiers.bankAccountHash}`);
        if (identifiers.deviceFingerprint)
            parts.push(`device:${identifiers.deviceFingerprint}`);
        if (identifiers.ipAddress)
            parts.push(`ip:${identifiers.ipAddress}`);
        return `actor:${parts.join(":")}`;
    }
    actorByIdKey(actorId) {
        return `actor:id:${actorId}`;
    }
    /**
     * Get merchant with caching
     */
    async getMerchant(merchantId) {
        const cached = await this.redis.getCache(this.merchantKey(merchantId));
        if (cached) {
            logger_1.Logger.debug("Merchant cache hit", { merchantId });
            return cached;
        }
        logger_1.Logger.debug("Merchant cache miss, fetching from DB", { merchantId });
        const merchant = await this.shardRouter.executeScoped(merchantId, async (db) => {
            return db.merchant.findUnique({
                where: { id: merchantId },
            });
        });
        if (!merchant)
            return null;
        const cachedMerchant = {
            ...merchant,
            mode: environment_resolver_1.EnvironmentResolver.resolve(merchant),
        };
        // Cache for 5 minutes (shorter for balance, longer for static data)
        await this.redis.cache(this.merchantKey(merchantId), cachedMerchant, 300);
        // Also cache userId separately for faster lookups
        await this.redis.cache(this.merchantUserIdKey(merchantId), merchant.userId, 300);
        return cachedMerchant;
    }
    /**
     * Get merchant userId only (faster)
     */
    async getMerchantUserId(merchantId) {
        // Try userId cache first
        const cachedUserId = await this.redis.getCache(this.merchantUserIdKey(merchantId));
        if (cachedUserId) {
            logger_1.Logger.debug("Merchant userId cache hit", { merchantId });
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
    async invalidateMerchantCache(merchantId) {
        await this.redis.invalidateCache(this.merchantKey(merchantId));
        await this.redis.invalidateCache(this.merchantUserIdKey(merchantId));
        logger_1.Logger.debug("Invalidated merchant cache", { merchantId });
    }
    /**
     * Get actor with caching
     */
    async getActor(identifiers, shardingKey) {
        const cacheKey = this.actorKey(identifiers);
        const cached = await this.redis.getCache(cacheKey);
        if (cached) {
            logger_1.Logger.debug("Actor cache hit", { actorId: cached.id });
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
    async getActorById(actorId, shardingKey) {
        const cacheKey = this.actorByIdKey(actorId);
        const cached = await this.redis.getCache(cacheKey);
        if (cached) {
            logger_1.Logger.debug("Actor by ID cache hit", { actorId });
            return cached;
        }
        const actor = await this.shardRouter.executeScoped(shardingKey, async (db) => {
            return db.paymentActor.findUnique({
                where: { id: actorId },
            });
        });
        if (actor) {
            // Cache for 1 hour
            await this.redis.cache(cacheKey, actor, 3600);
        }
        return actor;
    }
    /**
     * Cache actor after creation/find
     */
    async cacheActor(actor, identifiers) {
        // Cache by ID
        await this.redis.cache(this.actorByIdKey(actor.id), actor, 3600);
        // Cache by identifiers
        const cacheKey = this.actorKey(identifiers);
        await this.redis.cache(cacheKey, { id: actor.id, lastSeenAt: new Date().toISOString() }, 3600);
    }
    /**
     * Invalidate actor cache
     */
    async invalidateActorCache(actorId) {
        await this.redis.invalidateCache(this.actorByIdKey(actorId));
        // Can't invalidate by composite key easily, so we'll let it expire naturally
    }
    async getTierLimit(tier) {
        const cached = await this.redis.getCache(this.tierKey(tier));
        if (cached) {
            return { maxAmount: new library_1.Decimal(cached.maxAmount) };
        }
        const record = await this.shardRouter.executeGlobal(async (db) => {
            return db.merchantLimit.findFirst({ where: { tier } });
        });
        if (!record)
            throw new Error(`Tier limit missing for ${tier}`);
        const limit = { maxAmount: record.maxAmount };
        await this.redis.cache(this.tierKey(tier), limit, 3600);
        return limit;
    }
    async getVelocityLimit(tier) {
        const cached = await this.redis.getCache(this.velocityKey(tier));
        if (cached) {
            return {
                maxDailyVolume: new library_1.Decimal(cached.maxDailyVolume),
                maxMonthlyVolume: new library_1.Decimal(cached.maxMonthlyVolume),
                maxDailyCount: cached.maxDailyCount,
                maxMonthlyCount: cached.maxMonthlyCount,
            };
        }
        const record = await this.shardRouter.executeGlobal(async (db) => {
            return db.merchantVelocityLimit.findFirst({ where: { tier } });
        });
        if (!record)
            throw new Error(`Velocity limit missing for ${tier}`);
        const limit = {
            maxDailyVolume: record.maxDailyVolume,
            maxMonthlyVolume: record.maxMonthlyVolume,
            maxDailyCount: record.maxDailyCount,
            maxMonthlyCount: record.maxMonthlyCount,
        };
        await this.redis.cache(this.velocityKey(tier), limit, 3600);
        return limit;
    }
    async getLimitedModeLimits() {
        const cached = await this.redis.getCache(this.limitedModeKey());
        if (cached)
            return cached;
        const limits = {
            maxAmount: 1000,
            dailyVolume: 5000,
            dailyCount: 50,
        };
        await this.redis.cache(this.limitedModeKey(), limits, 3600);
        return limits;
    }
    velocityStatsKey(merchantId, environment) {
        return `velocity:stats:${merchantId}:${environment || "all"}`;
    }
    async getCachedVelocityStats(merchantId, environment, compute) {
        const key = this.velocityStatsKey(merchantId, environment);
        const cached = await this.redis.getCache(key);
        if (cached)
            return cached;
        const stats = await compute();
        await this.redis.cache(key, stats, 30);
        return stats;
    }
    async clearTierCache(tier) {
        await this.redis.invalidateCache(`merchant:tier:${tier}`);
        await this.redis.invalidateCache(`merchant:velocity:${tier}`);
    }
}
exports.CacheService = CacheService;
