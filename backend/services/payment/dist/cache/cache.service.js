"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CacheService = void 0;
// backend/services/payment/src/cache/cache.service.ts
const prisma_1 = require("../../../../shared/src/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const prisma = new prisma_1.PrismaClient();
class CacheService {
    constructor(redis) {
        this.redis = redis;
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
    async getTierLimit(tier) {
        const cached = await this.redis.getCache(this.tierKey(tier));
        if (cached) {
            return {
                maxAmount: new library_1.Decimal(cached.maxAmount),
            };
        }
        const record = await prisma.merchantLimit.findFirst({ where: { tier } });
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
        const record = await prisma.merchantVelocityLimit.findFirst({
            where: { tier },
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
    async clearTierCache(tier) {
        await this.redis.invalidateCache(`merchant:tier:${tier}`);
        await this.redis.invalidateCache(`merchant:velocity:${tier}`);
    }
}
exports.CacheService = CacheService;
