"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionPlanService = void 0;
const cache_service_1 = require("@shared/database/cache-service");
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
class SubscriptionPlanService {
    constructor(shardRouter, redis, productService) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.productService = productService;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
    }
    async resolveMerchantUserId(merchantId) {
        const merchantUserId = await this.cacheService.getMerchantUserId(merchantId);
        if (!merchantUserId)
            throw new Error(`Merchant not found: ${merchantId}`);
        return merchantUserId;
    }
    async createPlan(input) {
        let resolved = {
            amount: input.amount,
            currency: input.currency,
            interval: input.interval,
            trialPeriodDays: input.trialPeriodDays,
            setupFee: input.setupFee,
            productId: undefined,
        };
        if (input.productPriceId) {
            const price = await this.productService.resolvePriceForUse(input.productPriceId, input.merchantId, input.environment, "RECURRING");
            resolved = {
                amount: Number(price.amount),
                currency: price.currency,
                interval: price.interval,
                trialPeriodDays: price.trialPeriodDays ?? undefined,
                setupFee: price.setupFee ? Number(price.setupFee) : undefined,
                productId: price.productId,
            };
        }
        if (resolved.amount < 0)
            throw new Error("Plan amount cannot be negative");
        if (resolved.setupFee !== undefined && resolved.setupFee < 0)
            throw new Error("Setup fee cannot be negative");
        if (resolved.trialPeriodDays !== undefined && resolved.trialPeriodDays < 0)
            throw new Error("Trial period cannot be negative");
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
                    setupFee: input.setupFee !== undefined ? new library_1.Decimal(input.setupFee) : null,
                    features: input.features || [],
                    metadata: input.metadata || {},
                    status: prisma_1.SubscriptionPlanStatus.ACTIVE,
                    environment: input.environment,
                    productId: resolved.productId ?? null,
                    productPriceId: input.productPriceId ?? null,
                },
            });
            logger_1.Logger.info("Subscription plan created", {
                planId: plan.id,
                merchantId: input.merchantId,
                amount: input.amount,
                interval: input.interval,
                environment: input.environment,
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
                    _count: {
                        select: {
                            subscriptions: true,
                        },
                    },
                },
                orderBy: {
                    createdAt: "desc",
                },
            });
        });
    }
    async getPlan(planId, environment) {
        const planLocator = await this.shardRouter.executeGlobal(async (db) => {
            return db.subscriptionPlan.findUnique({
                where: {
                    id: planId,
                },
                select: {
                    merchantId: true,
                    environment: true,
                    merchant: {
                        select: {
                            userId: true,
                        },
                    },
                },
            });
        });
        if (!planLocator)
            throw new Error("Subscription plan not found");
        if (planLocator.environment !== environment)
            throw new Error("Subscription plan not found");
        const merchantUserId = planLocator.merchant.userId;
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const plan = await db.subscriptionPlan.findFirst({
                where: {
                    id: planId,
                    merchantId: planLocator.merchantId,
                    environment,
                    status: prisma_1.SubscriptionPlanStatus.ACTIVE,
                },
            });
            if (!plan)
                throw new Error("Subscription plan not found");
            return plan;
        });
    }
    async updatePlan(planId, merchantId, environment, input) {
        if (input.amount !== undefined && input.amount < 0) {
            throw new Error("Plan amount cannot be negative");
        }
        if (input.setupFee !== undefined && input.setupFee < 0) {
            throw new Error("Setup fee cannot be negative");
        }
        if (input.trialPeriodDays !== undefined && input.trialPeriodDays < 0) {
            throw new Error("Trial period cannot be negative");
        }
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const plan = await db.subscriptionPlan.findFirst({
                where: {
                    id: planId,
                    merchantId,
                    environment,
                },
            });
            if (!plan)
                throw new Error("Plan not found");
            return db.subscriptionPlan.update({
                where: {
                    id: planId,
                },
                data: {
                    name: input.name,
                    description: input.description,
                    amount: input.amount !== undefined ? new library_1.Decimal(input.amount) : undefined,
                    interval: input.interval,
                    trialPeriodDays: input.trialPeriodDays,
                    setupFee: input.setupFee !== undefined
                        ? new library_1.Decimal(input.setupFee)
                        : undefined,
                    status: input.status,
                    features: input.features,
                },
            });
        });
    }
}
exports.SubscriptionPlanService = SubscriptionPlanService;
