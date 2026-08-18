"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductService = void 0;
const cache_service_1 = require("@shared/database/cache-service");
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
class ProductService {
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
    async createProduct(input) {
        if (!input.name?.trim())
            throw new Error("Product name is required");
        const merchantUserId = await this.resolveMerchantUserId(input.merchantId);
        return this.shardRouter.executeScoped(merchantUserId, (db) => db.product.create({
            data: {
                merchantId: input.merchantId,
                environment: input.environment,
                name: input.name.trim(),
                description: input.description?.trim() || null,
                imageUrl: input.imageUrl || null,
                status: prisma_1.ProductStatus.ACTIVE,
            },
        }));
    }
    async getProducts(merchantId, environment, includeArchived = false) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, (db) => db.product.findMany({
            where: {
                merchantId,
                environment,
                status: includeArchived ? undefined : prisma_1.ProductStatus.ACTIVE,
            },
            include: {
                prices: { where: { isActive: true }, orderBy: { createdAt: "desc" } },
            },
            orderBy: { createdAt: "desc" },
        }));
    }
    async getProduct(productId, merchantId, environment) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        const product = await this.shardRouter.executeScoped(merchantUserId, (db) => db.product.findFirst({
            where: { id: productId, merchantId, environment },
            include: {
                prices: { where: { isActive: true }, orderBy: { createdAt: "desc" } },
            },
        }));
        if (!product)
            throw new Error("Product not found");
        return product;
    }
    async updateProduct(productId, merchantId, environment, input) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const existing = await db.product.findFirst({
                where: { id: productId, merchantId, environment },
            });
            if (!existing)
                throw new Error("Product not found");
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
    async archiveProduct(productId, merchantId, environment) {
        return this.updateProduct(productId, merchantId, environment, {
            status: prisma_1.ProductStatus.ARCHIVED,
        });
    }
    // -------------------- PRICES --------------------
    async createPrice(input) {
        if (input.amount < 0)
            throw new Error("Price amount cannot be negative");
        if (input.type === prisma_1.PriceType.RECURRING && !input.interval) {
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
            if (!product)
                throw new Error("Product not found");
            return db.productPrice.create({
                data: {
                    productId: input.productId,
                    merchantId: input.merchantId,
                    environment: input.environment,
                    type: input.type,
                    amount: new library_1.Decimal(input.amount),
                    currency: input.currency,
                    interval: input.type === prisma_1.PriceType.RECURRING ? input.interval : null,
                    trialPeriodDays: input.type === prisma_1.PriceType.RECURRING ? input.trialPeriodDays : null,
                    setupFee: input.type === prisma_1.PriceType.RECURRING && input.setupFee !== undefined
                        ? new library_1.Decimal(input.setupFee)
                        : null,
                    isActive: true,
                },
            });
        });
    }
    async deactivatePrice(priceId, merchantId) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        return this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const price = await db.productPrice.findFirst({
                where: { id: priceId, merchantId },
            });
            if (!price)
                throw new Error("Price not found");
            return db.productPrice.update({
                where: { id: priceId },
                data: { isActive: false },
            });
        });
    }
    /** Used internally by payment/subscription creation to validate + snapshot
     *  a price at the moment a link or plan is created. */
    async resolvePriceForUse(priceId, merchantId, environment, expectedType) {
        const merchantUserId = await this.resolveMerchantUserId(merchantId);
        const price = await this.shardRouter.executeScoped(merchantUserId, (db) => db.productPrice.findFirst({
            where: { id: priceId, merchantId, environment, isActive: true },
            include: { product: true },
        }));
        if (!price)
            throw new Error("Price not found or inactive");
        if (price.type !== expectedType) {
            throw new Error(`This price is configured as ${price.type}, not ${expectedType}`);
        }
        if (price.product.status !== prisma_1.ProductStatus.ACTIVE) {
            throw new Error("This product has been archived");
        }
        return price;
    }
}
exports.ProductService = ProductService;
