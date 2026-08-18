import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { Environment, Currency, BillingInterval, ProductStatus, PriceType } from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
export declare class ProductService {
    private shardRouter;
    private redis;
    private cacheService;
    constructor(shardRouter: ShardRouter, redis: RedisClient);
    private resolveMerchantUserId;
    createProduct(input: {
        merchantId: string;
        environment: Environment;
        name: string;
        description?: string;
        imageUrl?: string;
    }): Promise<{
        id: string;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        merchantId: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        description: string | null;
        imageUrl: string | null;
    }>;
    getProducts(merchantId: string, environment: Environment, includeArchived?: boolean): Promise<({
        prices: {
            id: string;
            amount: Decimal;
            merchantId: string;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
            createdAt: Date;
            productId: string;
            setupFee: Decimal | null;
            trialPeriodDays: number | null;
            type: import("@shared/generated/prisma").$Enums.PriceType;
            isActive: boolean;
        }[];
    } & {
        id: string;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        merchantId: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        description: string | null;
        imageUrl: string | null;
    })[]>;
    getProduct(productId: string, merchantId: string, environment: Environment): Promise<{
        prices: {
            id: string;
            amount: Decimal;
            merchantId: string;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
            createdAt: Date;
            productId: string;
            setupFee: Decimal | null;
            trialPeriodDays: number | null;
            type: import("@shared/generated/prisma").$Enums.PriceType;
            isActive: boolean;
        }[];
    } & {
        id: string;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        merchantId: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        description: string | null;
        imageUrl: string | null;
    }>;
    updateProduct(productId: string, merchantId: string, environment: Environment, input: Partial<{
        name: string;
        description: string;
        imageUrl: string;
        status: ProductStatus;
    }>): Promise<{
        id: string;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        merchantId: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        description: string | null;
        imageUrl: string | null;
    }>;
    archiveProduct(productId: string, merchantId: string, environment: Environment): Promise<{
        id: string;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        merchantId: string;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        description: string | null;
        imageUrl: string | null;
    }>;
    createPrice(input: {
        productId: string;
        merchantId: string;
        environment: Environment;
        type: PriceType;
        amount: number;
        currency: Currency;
        interval?: BillingInterval;
        trialPeriodDays?: number;
        setupFee?: number;
    }): Promise<{
        id: string;
        amount: Decimal;
        merchantId: string;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
        createdAt: Date;
        productId: string;
        setupFee: Decimal | null;
        trialPeriodDays: number | null;
        type: import("@shared/generated/prisma").$Enums.PriceType;
        isActive: boolean;
    }>;
    deactivatePrice(priceId: string, merchantId: string): Promise<{
        id: string;
        amount: Decimal;
        merchantId: string;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
        createdAt: Date;
        productId: string;
        setupFee: Decimal | null;
        trialPeriodDays: number | null;
        type: import("@shared/generated/prisma").$Enums.PriceType;
        isActive: boolean;
    }>;
    /** Used internally by payment/subscription creation to validate + snapshot
     *  a price at the moment a link or plan is created. */
    resolvePriceForUse(priceId: string, merchantId: string, environment: Environment, expectedType: PriceType): Promise<{
        product: {
            id: string;
            status: import("@shared/generated/prisma").$Enums.ProductStatus;
            merchantId: string;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            name: string;
            createdAt: Date;
            updatedAt: Date;
            description: string | null;
            imageUrl: string | null;
        };
    } & {
        id: string;
        amount: Decimal;
        merchantId: string;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
        createdAt: Date;
        productId: string;
        setupFee: Decimal | null;
        trialPeriodDays: number | null;
        type: import("@shared/generated/prisma").$Enums.PriceType;
        isActive: boolean;
    }>;
}
