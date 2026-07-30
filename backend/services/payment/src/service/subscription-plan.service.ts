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

export class SubscriptionPlanService {
  private cacheService: CacheService;

  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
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
  }) {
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
          setupFee: input.setupFee ? new Decimal(input.setupFee) : null,
          features: input.features || [],
          metadata: input.metadata || {},
          status: SubscriptionPlanStatus.ACTIVE,
          environment: input.environment,
        },
      });

      Logger.info("Subscription plan created", {
        planId: plan.id,
        merchantId: input.merchantId,
        amount: input.amount,
        interval: input.interval,
      });

      return plan;
    });
  }

  async getPlans(
    merchantId: string,
    environment: Environment,
    includeInactive: boolean = false,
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
          _count: { select: { subscriptions: true } },
        },
      });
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
      status: SubscriptionPlanStatus;
      features: string[];
    }>,
  ) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const plan = await db.subscriptionPlan.findFirst({
        where: { id: planId, merchantId, environment },
      });
      if (!plan) throw new Error("Plan not found");

      return db.subscriptionPlan.update({
        where: { id: planId },
        data: {
          name: input.name,
          description: input.description,
          amount:
            input.amount !== undefined ? new Decimal(input.amount) : undefined,
          interval: input.interval,
          trialPeriodDays: input.trialPeriodDays,
          status: input.status,
          features: input.features,
        },
      });
    });
  }
}
