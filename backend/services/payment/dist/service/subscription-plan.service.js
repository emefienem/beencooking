"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionPlanService = void 0;
const cache_service_1 = require("@shared/database/cache-service");
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
class SubscriptionPlanService {
    constructor(shardRouter, redis) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
    }
    async resolveMerchantUserId(merchantId) {
        const merchantUserId = await this.cacheService.getMerchantUserId(merchantId);
        if (!merchantUserId)
            throw new Error(`Merchant not found: ${merchantId}`);
        return merchantUserId;
    }
    async createPlan(input) {
        const merchantUserId = await this.resolveMerchantUserId(input.merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const plan = await db.subscriptionPlan.create({
                data: {
                    merchantId: input.merchantId,
                    name: input.name,
                    description: input.description,
                    amount: new library_1.Decimal(input.amount),
                    currency: input.currency,
                    interval: input.interval,
                    trialPeriodDays: input.trialPeriodDays,
                    setupFee: input.setupFee ? new library_1.Decimal(input.setupFee) : null,
                    features: input.features || [],
                    metadata: input.metadata || {},
                    status: prisma_1.SubscriptionPlanStatus.ACTIVE,
                    environment: input.environment,
                },
            });
            logger_1.Logger.info("Subscription plan created", {
                planId: plan.id,
                merchantId: input.merchantId,
                amount: input.amount,
                interval: input.interval,
            });
            return plan;
        });
    }
    async getPlans(merchantId, environment, includeInactive = false) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            return db.subscriptionPlan.findMany({
                where: {
                    merchantId,
                    environment,
                    status: includeInactive ? undefined : prisma_1.SubscriptionPlanStatus.ACTIVE,
                },
                include: {
                    _count: { select: { subscriptions: true } },
                },
            });
        });
    }
    async updatePlan(planId, merchantId, environment, input) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const plan = await db.subscriptionPlan.findFirst({
                where: { id: planId, merchantId, environment },
            });
            if (!plan)
                throw new Error("Plan not found");
            return db.subscriptionPlan.update({
                where: { id: planId },
                data: {
                    name: input.name,
                    description: input.description,
                    amount: input.amount !== undefined ? new library_1.Decimal(input.amount) : undefined,
                    interval: input.interval,
                    trialPeriodDays: input.trialPeriodDays,
                    status: input.status,
                    features: input.features,
                },
            });
        });
    }
}
exports.SubscriptionPlanService = SubscriptionPlanService;
