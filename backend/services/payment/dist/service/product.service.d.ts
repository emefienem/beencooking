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
        merchantId: string;
        name: string;
        description: string | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        createdAt: Date;
        updatedAt: Date;
        imageUrl: string | null;
    }>;
    getProducts(merchantId: string, environment: Environment, includeArchived?: boolean): Promise<({
        prices: {
            type: import("@shared/generated/prisma").$Enums.PriceType;
            id: string;
            merchantId: string;
            productId: string;
            amount: Decimal;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            setupFee: Decimal | null;
            trialPeriodDays: number | null;
            createdAt: Date;
            isActive: boolean;
        }[];
    } & {
        id: string;
        merchantId: string;
        name: string;
        description: string | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        createdAt: Date;
        updatedAt: Date;
        imageUrl: string | null;
    })[]>;
    getProduct(productId: string, merchantId: string, environment: Environment): Promise<{
        prices: {
            type: import("@shared/generated/prisma").$Enums.PriceType;
            id: string;
            merchantId: string;
            productId: string;
            amount: Decimal;
            currency: import("@shared/generated/prisma").$Enums.Currency;
            interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            setupFee: Decimal | null;
            trialPeriodDays: number | null;
            createdAt: Date;
            isActive: boolean;
        }[];
    } & {
        id: string;
        merchantId: string;
        name: string;
        description: string | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        createdAt: Date;
        updatedAt: Date;
        imageUrl: string | null;
    }>;
    updateProduct(productId: string, merchantId: string, environment: Environment, input: Partial<{
        name: string;
        description: string;
        imageUrl: string;
        status: ProductStatus;
    }>): Promise<{
        id: string;
        merchantId: string;
        name: string;
        description: string | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        createdAt: Date;
        updatedAt: Date;
        imageUrl: string | null;
    }>;
    archiveProduct(productId: string, merchantId: string, environment: Environment): Promise<{
        id: string;
        merchantId: string;
        name: string;
        description: string | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        status: import("@shared/generated/prisma").$Enums.ProductStatus;
        createdAt: Date;
        updatedAt: Date;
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
        type: import("@shared/generated/prisma").$Enums.PriceType;
        id: string;
        merchantId: string;
        productId: string;
        amount: Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        setupFee: Decimal | null;
        trialPeriodDays: number | null;
        createdAt: Date;
        isActive: boolean;
    }>;
    deactivatePrice(priceId: string, merchantId: string): Promise<{
        type: import("@shared/generated/prisma").$Enums.PriceType;
        id: string;
        merchantId: string;
        productId: string;
        amount: Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        setupFee: Decimal | null;
        trialPeriodDays: number | null;
        createdAt: Date;
        isActive: boolean;
    }>;
    /** Used internally by payment/subscription creation to validate + snapshot
     *  a price at the moment a link or plan is created. */
    resolvePriceForUse(priceId: string, merchantId: string, environment: Environment, expectedType: PriceType): Promise<{
        product: {
            id: string;
            merchantId: string;
            name: string;
            description: string | null;
            environment: import("@shared/generated/prisma").$Enums.Environment;
            status: import("@shared/generated/prisma").$Enums.ProductStatus;
            createdAt: Date;
            updatedAt: Date;
            imageUrl: string | null;
        };
    } & {
        type: import("@shared/generated/prisma").$Enums.PriceType;
        id: string;
        merchantId: string;
        productId: string;
        amount: Decimal;
        currency: import("@shared/generated/prisma").$Enums.Currency;
        interval: import("@shared/generated/prisma").$Enums.BillingInterval | null;
        environment: import("@shared/generated/prisma").$Enums.Environment;
        setupFee: Decimal | null;
        trialPeriodDays: number | null;
        createdAt: Date;
        isActive: boolean;
    }>;
}
