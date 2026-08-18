import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { CacheService } from "@shared/database/cache-service";
import {
  BillingInterval,
  Currency,
  Environment,
  SubscriptionPlanStatus,
} from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { Logger } from "@shared/logger/logger";
import { ProductService } from "./product.service";

export class SubscriptionPlanService {
  private cacheService: CacheService;

  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
    private productService: ProductService,
  ) {
    this.cacheService = new CacheService(redis, shardRouter);
  }

  private async resolveMerchantUserId(merchantId: string): Promise<string> {
    const merchantUserId =
      await this.cacheService.getMerchantUserId(merchantId);

    if (!merchantUserId) throw new Error(`Merchant not found: ${merchantId}`);

    return merchantUserId;
  }

  async createPlan(input: {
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
    productPriceId?: string;
  }) {
    let resolved = {
      amount: input.amount,
      currency: input.currency,
      interval: input.interval,
      trialPeriodDays: input.trialPeriodDays,
      setupFee: input.setupFee,
      productId: undefined as string | undefined,
    };

    if (input.productPriceId) {
      const price = await this.productService.resolvePriceForUse(
        input.productPriceId,
        input.merchantId,
        input.environment,
        "RECURRING",
      );
      resolved = {
        amount: Number(price.amount),
        currency: price.currency,
        interval: price.interval!,
        trialPeriodDays: price.trialPeriodDays ?? undefined,
        setupFee: price.setupFee ? Number(price.setupFee) : undefined,
        productId: price.productId,
      };
    }
    if (resolved.amount < 0) throw new Error("Plan amount cannot be negative");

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
          amount: new Decimal(input.amount),
          currency: input.currency,
          interval: input.interval,
          trialPeriodDays: input.trialPeriodDays,
          setupFee:
            input.setupFee !== undefined ? new Decimal(input.setupFee) : null,
          features: input.features || [],
          metadata: input.metadata || {},
          status: SubscriptionPlanStatus.ACTIVE,
          environment: input.environment,
          productId: resolved.productId ?? null,
          productPriceId: input.productPriceId ?? null,
        },
      });

      Logger.info("Subscription plan created", {
        planId: plan.id,
        merchantId: input.merchantId,
        amount: input.amount,
        interval: input.interval,
        environment: input.environment,
      });
      return plan;
    });
  }

  async getPlans(
    merchantId: string,
    environment: Environment,
    includeInactive = false,
  ) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      return db.subscriptionPlan.findMany({
        where: {
          merchantId,

          environment,

          status: includeInactive ? undefined : SubscriptionPlanStatus.ACTIVE,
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

  async getPlan(planId: string, environment: Environment) {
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

    if (!planLocator) throw new Error("Subscription plan not found");
    if (planLocator.environment !== environment)
      throw new Error("Subscription plan not found");

    const merchantUserId = planLocator.merchant.userId;

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const plan = await db.subscriptionPlan.findFirst({
        where: {
          id: planId,
          merchantId: planLocator.merchantId,
          environment,
          status: SubscriptionPlanStatus.ACTIVE,
        },
      });

      if (!plan) throw new Error("Subscription plan not found");
      return plan;
    });
  }

  async updatePlan(
    planId: string,
    merchantId: string,
    environment: Environment,
    input: Partial<{
      name: string;
      description: string;
      amount: number;
      interval: BillingInterval;
      trialPeriodDays: number;
      setupFee: number;
      status: SubscriptionPlanStatus;
      features: string[];
    }>,
  ) {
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
      if (!plan) throw new Error("Plan not found");

      return db.subscriptionPlan.update({
        where: {
          id: planId,
        },

        data: {
          name: input.name,
          description: input.description,
          amount:
            input.amount !== undefined ? new Decimal(input.amount) : undefined,
          interval: input.interval,
          trialPeriodDays: input.trialPeriodDays,
          setupFee:
            input.setupFee !== undefined
              ? new Decimal(input.setupFee)
              : undefined,
          status: input.status,
          features: input.features,
        },
      });
    });
  }
}
