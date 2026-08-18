// backend/services/payment/src/service/product.service.ts
import { ShardRouter } from "@shared/database/shard-router";
import { CacheService } from "@shared/database/cache-service";
import { RedisClient } from "@shared/database/redis";
import {
  Environment,
  Currency,
  BillingInterval,
  ProductStatus,
  PriceType,
} from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { Logger } from "@shared/logger/logger";

export class ProductService {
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

  async createProduct(input: {
    merchantId: string;
    environment: Environment;
    name: string;
    description?: string;
    imageUrl?: string;
  }) {
    if (!input.name?.trim()) throw new Error("Product name is required");

    const merchantUserId = await this.resolveMerchantUserId(input.merchantId);

    return this.shardRouter.executeScoped(merchantUserId, (db) =>
      db.product.create({
        data: {
          merchantId: input.merchantId,
          environment: input.environment,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          imageUrl: input.imageUrl || null,
          status: ProductStatus.ACTIVE,
        },
      }),
    );
  }

  async getProducts(
    merchantId: string,
    environment: Environment,
    includeArchived = false,
  ) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    return this.shardRouter.executeScoped(merchantUserId, (db) =>
      db.product.findMany({
        where: {
          merchantId,
          environment,
          status: includeArchived ? undefined : ProductStatus.ACTIVE,
        },
        include: {
          prices: { where: { isActive: true }, orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  async getProduct(
    productId: string,
    merchantId: string,
    environment: Environment,
  ) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    const product = await this.shardRouter.executeScoped(merchantUserId, (db) =>
      db.product.findFirst({
        where: { id: productId, merchantId, environment },
        include: {
          prices: { where: { isActive: true }, orderBy: { createdAt: "desc" } },
        },
      }),
    );

    if (!product) throw new Error("Product not found");
    return product;
  }

  async updateProduct(
    productId: string,
    merchantId: string,
    environment: Environment,
    input: Partial<{
      name: string;
      description: string;
      imageUrl: string;
      status: ProductStatus;
    }>,
  ) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const existing = await db.product.findFirst({
        where: { id: productId, merchantId, environment },
      });
      if (!existing) throw new Error("Product not found");

      return db.product.update({
        where: { id: productId },
        data: {
          name: input.name?.trim(),
          description: input.description?.trim(),
          imageUrl: input.imageUrl,
          status: input.status,
        },
      });
    });
  }

  async archiveProduct(
    productId: string,
    merchantId: string,
    environment: Environment,
  ) {
    return this.updateProduct(productId, merchantId, environment, {
      status: ProductStatus.ARCHIVED,
    });
  }

  // -------------------- PRICES --------------------
  async createPrice(input: {
    productId: string;
    merchantId: string;
    environment: Environment;
    type: PriceType;
    amount: number;
    currency: Currency;
    interval?: BillingInterval;
    trialPeriodDays?: number;
    setupFee?: number;
  }) {
    if (input.amount < 0) throw new Error("Price amount cannot be negative");
    if (input.type === PriceType.RECURRING && !input.interval) {
      throw new Error("Billing interval is required for recurring prices");
    }
    if (input.setupFee !== undefined && input.setupFee < 0) {
      throw new Error("Setup fee cannot be negative");
    }
    if (input.trialPeriodDays !== undefined && input.trialPeriodDays < 0) {
      throw new Error("Trial period cannot be negative");
    }

    const merchantUserId = await this.resolveMerchantUserId(input.merchantId);

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const product = await db.product.findFirst({
        where: {
          id: input.productId,
          merchantId: input.merchantId,
          environment: input.environment,
        },
      });
      if (!product) throw new Error("Product not found");

      return db.productPrice.create({
        data: {
          productId: input.productId,
          merchantId: input.merchantId,
          environment: input.environment,
          type: input.type,
          amount: new Decimal(input.amount),
          currency: input.currency,
          interval: input.type === PriceType.RECURRING ? input.interval : null,
          trialPeriodDays:
            input.type === PriceType.RECURRING ? input.trialPeriodDays : null,
          setupFee:
            input.type === PriceType.RECURRING && input.setupFee !== undefined
              ? new Decimal(input.setupFee)
              : null,
          isActive: true,
        },
      });
    });
  }

  async deactivatePrice(priceId: string, merchantId: string) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    return this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const price = await db.productPrice.findFirst({
        where: { id: priceId, merchantId },
      });
      if (!price) throw new Error("Price not found");

      return db.productPrice.update({
        where: { id: priceId },
        data: { isActive: false },
      });
    });
  }

  /** Used internally by payment/subscription creation to validate + snapshot
   *  a price at the moment a link or plan is created. */
  async resolvePriceForUse(
    priceId: string,
    merchantId: string,
    environment: Environment,
    expectedType: PriceType,
  ) {
    const merchantUserId = await this.resolveMerchantUserId(merchantId);

    const price = await this.shardRouter.executeScoped(merchantUserId, (db) =>
      db.productPrice.findFirst({
        where: { id: priceId, merchantId, environment, isActive: true },
        include: { product: true },
      }),
    );

    if (!price) throw new Error("Price not found or inactive");
    if (price.type !== expectedType) {
      throw new Error(
        `This price is configured as ${price.type}, not ${expectedType}`,
      );
    }
    if (price.product.status !== ProductStatus.ACTIVE) {
      throw new Error("This product has been archived");
    }

    return price;
  }
}
