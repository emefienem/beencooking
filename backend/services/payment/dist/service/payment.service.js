"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
const risk_service_1 = require("../risk/risk.service");
const velocity_check_1 = require("@shared/database/velocity-check");
const cache_service_1 = require("@shared/database/cache-service");
const payment_actor_service_1 = require("./payment.actor.service");
const payment_types_1 = require("../types/payment.types");
const merchant_context_factory_1 = require("@shared/domain/merchant/merchant.context.factory");
const payment_router_1 = require("@shared/domain/payments/payment.router");
const environment_resolver_1 = require("@shared/domain/environment/environment.resolver");
const merchant_mode_1 = require("@shared/domain/environment/merchant.mode");
const limited_mode_guard_1 = require("@shared/domain/environment/limited.mode.guard");
const country_config_1 = require("@shared/domain/country/country.config");
const helper_1 = require("@shared/utils/helper");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const prisma_2 = require("@shared/generated/prisma");
class PaymentService {
    constructor(shardRouter, redis, kafka, stripeService, eventService, productService, providerRegistry) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.kafka = kafka;
        this.stripeService = stripeService;
        this.eventService = eventService;
        this.productService = productService;
        this.providerRegistry = providerRegistry;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
        this.actorService = new payment_actor_service_1.PaymentActorService(shardRouter, redis);
    }
    getMerchantCurrency(merchant, environment) {
        return environment === "LIVE"
            ? merchant.liveCurrency
            : merchant.testCurrency;
    }
    /** get balance for specific environment */
    getBalanceField(environment) {
        return environment === "LIVE" ? "liveBalance" : "testBalance";
    }
    /**
     * Link device to actor - optimized with batching and caching
     */
    async linkDeviceToActor(paymentActorId, fingerprint, shardingKey, userAgent) {
        // try to get device from cache first
        const deviceCacheKey = `device:${fingerprint}`;
        const cachedDevice = await this.redis.getCache(deviceCacheKey);
        let device;
        if (cachedDevice) {
            device = cachedDevice;
            logger_1.Logger.debug("Device cache hit", { fingerprint, deviceId: device.id });
        }
        else {
            // device not in cache, get from DB
            device = await this.shardRouter.executeScoped(shardingKey, async (db) => {
                let found = await db.actorDevice.findUnique({
                    where: { fingerprint },
                });
                if (!found) {
                    found = await db.actorDevice.create({
                        data: {
                            fingerprint,
                            deviceType: (0, helper_1.inferDeviceType)(userAgent),
                            firstSeenAt: new Date(),
                            lastSeenAt: new Date(),
                        },
                    });
                }
                else {
                    // update last seen asynchronously
                    db.actorDevice
                        .update({
                        where: { fingerprint },
                        data: { lastSeenAt: new Date() },
                    })
                        .catch(() => { });
                }
                return found;
            });
            // cache device for 1 hour
            await this.redis.cache(deviceCacheKey, device, 3600);
        }
        // check link existence using Redis set
        const linkKey = `device:link:${paymentActorId}:${device.id}`;
        const linkExists = await this.redis.get(linkKey);
        if (linkExists) {
            // link exists, update confidence asynchronously
            this.updateDeviceConfidenceAsync(shardingKey, paymentActorId, device.id);
            return;
        }
        // create link
        const existingLink = await this.shardRouter.executeScoped(shardingKey, async (db) => {
            return db.paymentActorDevice.findFirst({
                where: {
                    paymentActorId,
                    actorDeviceId: device.id,
                },
            });
        });
        if (!existingLink) {
            await this.shardRouter.executeScoped(shardingKey, async (db) => {
                await db.paymentActorDevice.create({
                    data: {
                        paymentActorId,
                        actorDeviceId: device.id,
                        confidence: 0.5,
                        linkedAt: new Date(),
                    },
                });
            });
            // cache the link
            await this.redis.cache(linkKey, "exists", 3600);
        }
        else {
            // update confidence
            await this.shardRouter.executeScoped(shardingKey, async (db) => {
                const newConfidence = Math.min(existingLink.confidence + 0.1, 1.0);
                await db.paymentActorDevice.update({
                    where: { id: existingLink.id },
                    data: { confidence: newConfidence },
                });
            });
            // Update cache
            await this.redis.cache(linkKey, "exists", 3600);
        }
    }
    /**
     * Update device confidence asynchronously
     */
    async updateDeviceConfidenceAsync(shardingKey, paymentActorId, deviceId) {
        try {
            await this.shardRouter.executeScoped(shardingKey, async (db) => {
                const link = await db.paymentActorDevice.findFirst({
                    where: {
                        paymentActorId,
                        actorDeviceId: deviceId,
                    },
                });
                if (link) {
                    const newConfidence = Math.min(link.confidence + 0.1, 1.0);
                    await db.paymentActorDevice.update({
                        where: { id: link.id },
                        data: { confidence: newConfidence },
                    });
                }
            });
        }
        catch (error) {
            logger_1.Logger.warn("Failed to update device confidence asynchronously", {
                paymentActorId,
                deviceId,
                error,
            });
        }
    }
    // ================= CREATE PAYMENT INTENT =================
    async createPaymentIntent(input, environment) {
        const { merchantId, amount, description, ipAddress, deviceFingerprint, userAgent, bankAccountNumber, senderName, merchantCustomerRef, metadata, paymentType, subscriptionId, productPriceId, isInitialSubscriptionPayment, } = input;
        let resolvedAmount = amount;
        let resolvedDescription = description;
        let resolvedCurrency;
        let resolvedProductId;
        if (input.productPriceId) {
            const price = await this.productService.resolvePriceForUse(input.productPriceId, merchantId, environment, "ONE_TIME");
            resolvedAmount = Number(price.amount);
            resolvedCurrency = price.currency;
            resolvedDescription = resolvedDescription || price.product.name;
            resolvedProductId = price.productId;
        }
        // --- perf instrumentation ---
        const start = performance.now();
        await system_flag_guard_1.SystemFlagGuard.checkFlags(["maintenance", "payments"]);
        const [merchantUserId, customerCountry] = await Promise.all([
            this.cacheService.getMerchantUserId(merchantId),
            this.getCachedCountryFromIP(ipAddress),
        ]);
        if (!merchantUserId)
            throw new Error(`Merchant not found: ${merchantId}`);
        const { id: paymentActorId, isNew: isNewActor } = await this.actorService.findOrCreatePaymentActor({
            deviceFingerprint,
            ipAddress,
            bankAccountNumber,
            senderName,
            country: customerCountry,
            userAgent,
        }, merchantUserId);
        if (deviceFingerprint) {
            this.linkDeviceToActor(paymentActorId, deviceFingerprint, merchantUserId, userAgent).catch((err) => logger_1.Logger.warn("Device link failed", {
                paymentActorId,
                error: err.message,
            }));
        }
        const quickRisk = this.quickRiskEstimate(amount, customerCountry);
        let merchantTierForRisk;
        const paymentIntent = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const tScope0 = performance.now();
            const merchant = await this.cacheService.getMerchant(merchantId);
            if (!merchant)
                throw new Error(`Merchant not found: ${merchantId}`);
            merchantTierForRisk = merchant.tier;
            logger_1.Logger.info("Merchant loaded", {
                tier: merchant.tier,
                isVerified: merchant.isVerified,
                mode: merchant.mode,
            });
            const merchantMode = environment_resolver_1.EnvironmentResolver.resolve(merchant);
            if (merchantMode === merchant_mode_1.MerchantMode.SUSPENDED) {
                throw new Error("This account is suspended");
            }
            if (environment === "LIVE") {
                if (!merchant.isVerified) {
                    throw new Error("Live payments require KYC approval");
                }
                if (merchantMode === merchant_mode_1.MerchantMode.TEST) {
                    throw new Error("This account is in test mode. Complete KYC to process live payments");
                }
            }
            const currency = this.getMerchantCurrency(merchant, environment);
            const merchantContext = (0, merchant_context_factory_1.buildMerchantContext)(merchant);
            const tierLimit = await this.cacheService.getTierLimit(merchantContext.tier);
            const velocityLimit = await this.cacheService.getVelocityLimit(merchantContext.tier);
            if (!tierLimit || !velocityLimit) {
                throw new Error(`Limits not found for tier: ${merchant.tier}`);
            }
            if (amount > Number(tierLimit.maxAmount)) {
                throw new Error(`Amount ${amount} exceeds tier limit ${tierLimit.maxAmount}`);
            }
            const stats = await this.cacheService.getCachedVelocityStats(merchantId, environment, () => velocity_check_1.velocityCheckService.getVelocityStats(db, merchantId, environment));
            const velocityCheck = velocity_check_1.velocityCheckService.checkAgainstLimits(stats, amount, velocityLimit, environment);
            if (!velocityCheck.allowed)
                throw new Error(velocityCheck.reason || "Velocity limit exceeded");
            const expiresAt = new Date(Date.now() + PaymentService.INTENT_EXPIRY_MINUTES * 60000);
            const intent = await db.paymentIntent.create({
                data: {
                    merchantId,
                    paymentActorId,
                    merchantCustomerRef,
                    amount: resolvedAmount,
                    currency: resolvedCurrency,
                    description: resolvedDescription,
                    metadata: metadata ?? {},
                    status: prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                    environment,
                    expiresAt,
                    paymentType: paymentType ?? prisma_1.PaymentType.ONE_TIME,
                    subscriptionId: subscriptionId ?? null,
                    productId: resolvedProductId ?? null,
                    productPriceId: input.productPriceId ?? null,
                    isInitialSubscriptionPayment: isInitialSubscriptionPayment ?? false,
                },
            });
            logger_1.AuditLogger.audit("payment.intent.created", {
                actor: merchant.businessName,
                actorType: "MERCHANT",
                merchantId,
                amount,
                currency,
                environment,
                expiresAt,
            });
            return intent;
        });
        this.redis
            .set(`payment:intent:${paymentIntent.id}`, merchantUserId, 86400)
            .catch((err) => logger_1.Logger.warn("Failed to cache payment intent locator", {
            paymentIntentId: paymentIntent.id,
            error: err.message,
        }));
        this.eventService
            .record(merchantUserId, {
            paymentIntentId: paymentIntent.id,
            merchantId,
            // correlationId,
            // requestId,
            type: prisma_1.PaymentEventType.INTENT_CREATED,
            source: prisma_1.PaymentEventSource.API,
            status: paymentIntent.status,
            metadata: { amount, currency: paymentIntent.currency, environment },
        })
            .catch(() => { }); // already logs internally on failure
        const flags = {
            risk: system_flag_guard_1.SystemFlagGuard.isRiskEngineEnabled(),
            webhooks: system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled(),
        };
        this.runBackgroundPostCreate(paymentIntent.id, paymentActorId, merchantUserId, merchantId, amount, paymentIntent.currency, environment, flags, ipAddress, customerCountry, deviceFingerprint, merchantCustomerRef, merchantTierForRisk).catch((err) => logger_1.Logger.error("post-create background work failed", {
            intentId: paymentIntent.id,
            err: err.message,
        }));
        logger_1.Logger.info("createPaymentIntent perf", {
            paymentIntentId: paymentIntent.id,
            durationMs: Math.round(performance.now() - start),
        });
        return {
            id: paymentIntent.id,
            amount: paymentIntent.amount,
            currency: paymentIntent.currency,
            status: paymentIntent.status,
            environment: paymentIntent.environment,
            riskAnalysis: quickRisk,
            expiresAt: paymentIntent.expiresAt,
        };
    }
    async createPaymentIntentScoped(db, input, environment, merchantUserId) {
        const { merchantId, amount, description, ipAddress, deviceFingerprint, userAgent, bankAccountNumber, senderName, merchantCustomerRef, metadata, paymentType, subscriptionId, isInitialSubscriptionPayment, } = input;
        const start = performance.now();
        await system_flag_guard_1.SystemFlagGuard.checkFlags(["maintenance", "payments"]);
        const customerCountry = await this.getCachedCountryFromIP(ipAddress);
        const { id: paymentActorId } = await this.actorService.findOrCreatePaymentActor({
            deviceFingerprint,
            ipAddress,
            bankAccountNumber,
            senderName,
            country: customerCountry,
            userAgent,
        }, merchantUserId);
        if (deviceFingerprint) {
            this.linkDeviceToActor(paymentActorId, deviceFingerprint, merchantUserId, userAgent).catch((err) => logger_1.Logger.warn("Device link failed", {
                paymentActorId,
                error: err.message,
            }));
        }
        const quickRisk = this.quickRiskEstimate(amount, customerCountry);
        const merchant = await db.merchant.findUnique({
            where: {
                id: merchantId,
            },
        });
        if (!merchant)
            throw new Error(`Merchant not found: ${merchantId}`);
        logger_1.Logger.info("Merchant loaded", {
            tier: merchant.tier,
            isVerified: merchant.isVerified,
            mode: merchant.mode,
        });
        const merchantMode = environment_resolver_1.EnvironmentResolver.resolve(merchant);
        if (merchantMode === merchant_mode_1.MerchantMode.SUSPENDED) {
            throw new Error("This account is suspended");
        }
        if (environment === prisma_1.Environment.LIVE) {
            if (!merchant.isVerified) {
                throw new Error("Live payments require KYC approval");
            }
            if (merchantMode === merchant_mode_1.MerchantMode.TEST) {
                throw new Error("This account is in test mode. Complete KYC to process live payments");
            }
        }
        const currency = this.getMerchantCurrency(merchant, environment);
        const merchantContext = (0, merchant_context_factory_1.buildMerchantContext)(merchant);
        const tierLimit = await this.cacheService.getTierLimit(merchantContext.tier);
        const velocityLimit = await this.cacheService.getVelocityLimit(merchantContext.tier);
        if (!tierLimit || !velocityLimit) {
            throw new Error(`Limits not found for tier: ${merchant.tier}`);
        }
        if (amount > Number(tierLimit.maxAmount)) {
            throw new Error(`Amount ${amount} exceeds tier limit ${tierLimit.maxAmount}`);
        }
        const stats = await this.cacheService.getCachedVelocityStats(merchantId, environment, () => velocity_check_1.velocityCheckService.getVelocityStats(db, merchantId, environment));
        const velocityCheck = velocity_check_1.velocityCheckService.checkAgainstLimits(stats, amount, velocityLimit, environment);
        if (!velocityCheck.allowed) {
            throw new Error(velocityCheck.reason || "Velocity limit exceeded");
        }
        const expiresAt = new Date(Date.now() + PaymentService.INTENT_EXPIRY_MINUTES * 60000);
        const paymentIntent = await db.paymentIntent.create({
            data: {
                merchantId,
                paymentActorId,
                merchantCustomerRef,
                amount: new library_1.Decimal(amount),
                currency,
                description: description || "",
                metadata: metadata ?? {},
                status: prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                environment,
                expiresAt,
                paymentType: paymentType ?? prisma_1.PaymentType.ONE_TIME,
                subscriptionId: subscriptionId ?? null,
                isInitialSubscriptionPayment: isInitialSubscriptionPayment ?? false,
            },
        });
        logger_1.AuditLogger.audit("payment.intent.created", {
            actor: merchant.businessName,
            actorType: "MERCHANT",
            merchantId,
            amount,
            currency,
            environment,
            expiresAt,
        });
        this.redis
            .set(`payment:intent:${paymentIntent.id}`, merchantUserId, 86400)
            .catch((err) => logger_1.Logger.warn("Failed to cache payment intent locator", {
            paymentIntentId: paymentIntent.id,
            error: err.message,
        }));
        this.eventService
            .record(merchantUserId, {
            paymentIntentId: paymentIntent.id,
            merchantId,
            // correlationId,
            // requestId,
            type: prisma_1.PaymentEventType.INTENT_CREATED,
            source: prisma_1.PaymentEventSource.API,
            status: paymentIntent.status,
            metadata: { amount, currency: paymentIntent.currency, environment },
        })
            .catch(() => { }); // already logs internally on failure
        const flags = {
            risk: system_flag_guard_1.SystemFlagGuard.isRiskEngineEnabled(),
            webhooks: system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled(),
        };
        this.runBackgroundPostCreate(paymentIntent.id, paymentActorId, merchantUserId, merchantId, amount, paymentIntent.currency, environment, flags, ipAddress, customerCountry, deviceFingerprint, merchantCustomerRef, merchant.tier).catch((err) => logger_1.Logger.error("post-create background work failed", {
            intentId: paymentIntent.id,
            err: err.message,
        }));
        logger_1.Logger.info("createPaymentIntentScoped perf", {
            paymentIntentId: paymentIntent.id,
            merchantUserId,
            durationMs: Math.round(performance.now() - start),
        });
        return {
            id: paymentIntent.id,
            amount: paymentIntent.amount,
            currency: paymentIntent.currency,
            status: paymentIntent.status,
            environment: paymentIntent.environment,
            riskAnalysis: quickRisk,
            expiresAt: paymentIntent.expiresAt,
        };
    }
    quickRiskEstimate(amount, country) {
        let score;
        if (amount >= 200000) {
            score = 60;
        }
        else if (amount >= 50000) {
            score = 30;
        }
        else {
            score = 10;
        }
        let level;
        if (score >= 80) {
            level = prisma_1.RiskLevel.HIGH;
        }
        else if (score >= 60) {
            level = prisma_1.RiskLevel.MEDIUM;
        }
        else {
            level = prisma_1.RiskLevel.LOW;
        }
        return {
            score,
            level,
            recommendation: "APPROVE",
            signals: [],
        };
    }
    async runBackgroundPostCreate(paymentIntentId, paymentActorId, merchantUserId, merchantId, amount, currency, environment, flags, ipAddress, country, deviceFingerprint, merchantCustomerRef, merchantTier) {
        const promises = [];
        if (flags.risk) {
            promises.push(risk_service_1.RiskScoringService.calculateRiskScore({
                context: "INTENT",
                paymentIntentId,
                paymentActorId,
                amount,
                currency,
                ipAddress,
                country,
                deviceFingerprint,
                merchantTier,
            }, merchantUserId));
        }
        if (flags.webhooks && this.kafka) {
            promises.push(this.kafka.publishPaymentIntentCreated(paymentIntentId, merchantId, amount, currency, country, {
                merchantCustomerRef,
                environment,
            }));
        }
        else if (flags.webhooks) {
            logger_1.Logger.warn("Webhooks enabled but Kafka producer unavailable — skipping publish");
        }
        await Promise.allSettled(promises);
        // risk result is now persisted by calculateRiskScore itself;
        // confirmPaymentIntent reads it fresh from DB/cache at confirm-time
    }
    // ================= CONFIRM PAYMENT =================
    async confirmPaymentIntent(paymentIntentId, pathEnvironment) {
        const t0 = performance.now();
        const marks = {};
        const mark = (label) => {
            marks[label] = performance.now() - t0;
        };
        await system_flag_guard_1.SystemFlagGuard.checkFlags(["maintenance", "payments"]);
        mark("flagCheck");
        const lockKey = `intent:confirm:${paymentIntentId}`;
        const lock = await this.redis.acquireLock(lockKey, 30);
        mark("lockAcquire");
        if (!lock)
            throw new Error("Intent already locked");
        const expectedEnv = pathEnvironment === "live" ? "LIVE" : "TEST";
        const now = new Date();
        try {
            const updateResult = await this.shardRouter.executeGlobal(async (db) => {
                const result = await db.paymentIntent.updateMany({
                    where: {
                        id: paymentIntentId,
                        status: prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                        environment: expectedEnv,
                        expiresAt: { gt: now },
                    },
                    data: {
                        status: prisma_1.PaymentIntentStatus.PROCESSING,
                        confirmedAt: now,
                        processingStartedAt: now,
                    },
                });
                return result.count > 0 ? result : null;
            });
            mark("conditionalUpdate");
            if (updateResult && updateResult.count > 0) {
                const updated = {
                    id: paymentIntentId,
                    status: prisma_1.PaymentIntentStatus.PROCESSING,
                    confirmedAt: now,
                    environment: expectedEnv,
                };
                this.shardRouter
                    .executeGlobal(async (db) => {
                    const row = await db.paymentIntent.findUnique({
                        where: { id: paymentIntentId },
                        select: { merchantId: true },
                    });
                    return row ?? null;
                })
                    .then((row) => {
                    logger_1.AuditLogger.audit("payment.intent.confirmed", {
                        actor: "system",
                        actorType: "SYSTEM",
                        paymentIntentId,
                        merchantId: row?.merchantId,
                        environment: expectedEnv,
                    });
                    if (row?.merchantId) {
                        this.eventService
                            .record(row.merchantId, {
                            // note: merchantId, not merchantUserId — see caveat below
                            paymentIntentId,
                            merchantId: row.merchantId,
                            // correlationId,
                            // requestId,
                            type: prisma_1.PaymentEventType.INTENT_CONFIRMED,
                            source: prisma_1.PaymentEventSource.API,
                            status: "PROCESSING",
                        })
                            .catch(() => { });
                    }
                })
                    .catch((err) => logger_1.Logger.warn("Failed to audit-log payment.intent.confirmed", {
                    paymentIntentId,
                    error: err.message,
                }));
                mark("auditDispatched");
                logger_1.Logger.info("confirmPaymentIntent perf", {
                    paymentIntentId,
                    totalMs: Math.round(marks["auditDispatched"] * 100) / 100,
                    deltasMs: {
                        flagCheck: Math.round(marks["flagCheck"] * 100) / 100,
                        lockAcquire: Math.round((marks["lockAcquire"] - marks["flagCheck"]) * 100) /
                            100,
                        conditionalUpdate: Math.round((marks["conditionalUpdate"] - marks["lockAcquire"]) * 100) / 100,
                        auditDispatched: Math.round((marks["auditDispatched"] - marks["conditionalUpdate"]) * 100) / 100,
                    },
                    path: "happy",
                });
                return updated;
            }
            // failure path — only now pay the extra round trip to explain why.
            const intent = await this.shardRouter.executeGlobal(async (db) => {
                const candidate = await db.paymentIntent.findUnique({
                    where: { id: paymentIntentId },
                    select: {
                        status: true,
                        expiresAt: true,
                        environment: true,
                        merchantId: true,
                        merchant: { select: { userId: true } },
                    },
                });
                return candidate ?? null;
            });
            mark("failureLookup");
            if (!intent)
                throw new Error("Payment intent not found");
            const intentEnv = intent.environment === "LIVE" ? "live" : "test";
            if (intentEnv !== pathEnvironment) {
                throw new Error(`Environment mismatch: intent is ${intent.environment}, request is ${pathEnvironment.toUpperCase()}`);
            }
            if (intent.expiresAt < now) {
                await this.shardRouter.executeScoped(intent.merchant.userId, async (db) => {
                    await db.paymentIntent.update({
                        where: { id: paymentIntentId },
                        data: { status: prisma_1.PaymentIntentStatus.EXPIRED, expiresAt: now },
                    });
                });
                logger_1.AuditLogger.audit("payment.intent.expired", {
                    actor: "system",
                    actorType: "SYSTEM",
                    paymentIntentId,
                    expiresAt: intent.expiresAt,
                    environment: intent.environment,
                });
                throw new Error("Payment intent expired");
            }
            logger_1.Logger.info("confirmPaymentIntent perf", {
                paymentIntentId,
                totalMs: Math.round(marks["failureLookup"] * 100) / 100,
                deltasMs: {
                    flagCheck: Math.round(marks["flagCheck"] * 100) / 100,
                    lockAcquire: Math.round((marks["lockAcquire"] - marks["flagCheck"]) * 100) / 100,
                    conditionalUpdate: Math.round((marks["conditionalUpdate"] - marks["lockAcquire"]) * 100) / 100,
                    failureLookup: Math.round((marks["failureLookup"] - marks["conditionalUpdate"]) * 100) / 100,
                },
                path: "failure",
            });
            throw new Error(`Payment intent already ${intent.status.toLowerCase()}`);
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    // ================= PROCESS PAYMENT =================
    async cancelPaymentIntent(paymentIntentId, pathEnvironment) {
        const lockKey = `payment:${paymentIntentId}`;
        const lock = await this.redis.acquireLock(lockKey, 30);
        if (!lock)
            throw new Error("Cancellation in progress");
        try {
            const intent = await this.shardRouter.executeGlobal(async (db) => {
                const found = await db.paymentIntent.findUnique({
                    where: { id: paymentIntentId },
                    select: {
                        id: true,
                        status: true,
                        environment: true,
                        merchantId: true,
                        paymentActorId: true,
                        amount: true,
                        currency: true,
                        riskSnapshot: true,
                        stripePaymentIntentId: true,
                        adyenPspReference: true,
                        merchant: {
                            select: { id: true, userId: true, adyenMerchantAccount: true },
                        },
                    },
                });
                return found ?? null;
            });
            if (!intent)
                throw new Error("Payment intent not found");
            const intentEnv = intent.environment === "LIVE" ? "live" : "test";
            if (intentEnv !== pathEnvironment)
                throw new Error("Environment mismatch");
            const cancellableStatuses = [
                prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                prisma_1.PaymentIntentStatus.PROCESSING,
            ];
            if (!cancellableStatuses.includes(intent.status)) {
                throw new Error(`Cannot cancel payment intent in status ${intent.status}`);
            }
            if (intent.environment === prisma_1.Environment.LIVE) {
                const pendingProvider = intent.stripePaymentIntentId
                    ? prisma_2.PaymentProvider.STRIPE
                    : intent.adyenPspReference
                        ? prisma_2.PaymentProvider.ADYEN
                        : null;
                const providerPaymentId = intent.stripePaymentIntentId ?? intent.adyenPspReference ?? undefined;
                if (pendingProvider && providerPaymentId) {
                    try {
                        const gatewayImpl = this.providerRegistry.get(pendingProvider);
                        const cancelResult = await gatewayImpl.cancelPendingCharge({
                            providerPaymentId,
                            merchantAdyenAccount: pendingProvider === prisma_2.PaymentProvider.ADYEN
                                ? (intent.merchant.adyenMerchantAccount ?? undefined)
                                : undefined,
                            internalReference: paymentIntentId,
                        });
                        if (!cancelResult.success) {
                            logger_1.Logger.error("Provider payment cancellation was rejected", {
                                paymentIntentId,
                                provider: pendingProvider,
                                providerPaymentId,
                                failureReason: cancelResult.failureReason,
                            });
                            throw new Error(`Payment could not be canceled at the provider (${pendingProvider}): ${cancelResult.failureReason ?? "unknown reason"}`);
                        }
                        if (cancelResult.status === "pending") {
                            // Adyen — accepted, not yet confirmed. There is currently no
                            // reconciliation for the case where the shopper completes
                            // the challenge after this point and Adyen ends up
                            // capturing funds anyway despite the cancel request; the
                            // CANCELLATION webhook is logged but not acted on further.
                            // Flagged, not silently assumed safe.
                            logger_1.Logger.warn("Adyen cancel request accepted but not yet confirmed — proceeding with local cancellation optimistically", { paymentIntentId, providerPaymentId });
                        }
                        else {
                            logger_1.Logger.info("Provider payment canceled", {
                                paymentIntentId,
                                provider: pendingProvider,
                                providerPaymentId,
                            });
                        }
                    }
                    catch (error) {
                        logger_1.Logger.error("Failed to cancel payment at provider", {
                            paymentIntentId,
                            provider: pendingProvider,
                            providerPaymentId,
                            error: error.message,
                        });
                        throw new Error("Unable to cancel the live payment at the payment provider");
                    }
                }
            }
            const finalRisk = intent.riskSnapshot ?? {
                score: 0,
                level: prisma_1.RiskLevel.LOW,
                recommendation: "APPROVE",
                signals: [],
                summary: {},
                rulesTriggered: [],
            };
            // amount/fee/netAmount aren't persisted for CANCELED (no Transaction
            // row is created for that outcome) — fee/netAmount are just placeholders
            // to satisfy the shared function signature.
            const result = await this.finalizePaymentOutcome({
                paymentIntentId,
                merchantUserId: intent.merchant.userId,
                merchantId: intent.merchantId,
                paymentActorId: intent.paymentActorId,
                amount: Number(intent.amount),
                fee: 0,
                netAmount: 0,
                currency: intent.currency,
                environment: intent.environment,
                outcome: "CANCELED",
                finalRisk,
                stripePaymentIntentId: intent.stripePaymentIntentId ?? undefined,
                actor: "customer",
                actorType: "CUSTOMER",
            });
            if (result.alreadyFinalized) {
                // Lost a race — most likely a Stripe webhook finalized it first.
                // Re-read for an accurate response instead of a generic error.
                const currentIntent = await this.shardRouter.executeGlobal((db) => db.paymentIntent.findUnique({
                    where: { id: paymentIntentId },
                    select: { status: true, environment: true },
                }));
                if (!currentIntent)
                    throw new Error("Payment intent not found");
                if (currentIntent.environment !== intent.environment)
                    throw new Error("Environment mismatch");
                if (currentIntent.status === prisma_1.PaymentIntentStatus.CANCELLED) {
                    return { status: prisma_1.PaymentIntentStatus.CANCELLED };
                }
                throw new Error(`Payment intent could not be canceled because it is now ${currentIntent.status}`);
            }
            return { status: prisma_1.PaymentIntentStatus.CANCELLED };
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    async processPayment(input, pathEnvironment) {
        const { paymentIntentId, paymentMethod, cardToken, cardLast4, cardBrand, senderBankName, senderAccountLast4, ipAddress, userAgent, simulation, deviceFingerprint, } = input;
        const t0 = performance.now();
        const marks = {};
        const mark = (label) => {
            marks[label] = performance.now() - t0;
        };
        await system_flag_guard_1.SystemFlagGuard.checkFlags(["maintenance", "payments"]);
        mark("flagCheck");
        const lockKey = `payment:${paymentIntentId}`;
        const lock = await this.redis.acquireLock(lockKey, 60);
        mark("lockAcquire");
        if (!lock)
            throw new Error("Payment already processing");
        try {
            // parallelize: locator lookup + country lookup are independent of
            // each other, so no reason to pay their cost sequentially.
            const [cachedMerchantUserId, country] = await Promise.all([
                this.redis.get(`payment:intent:${paymentIntentId}`),
                this.getCachedCountryFromIP(ipAddress),
            ]);
            mark("countryAndLocatorLookup");
            const selectShape = {
                id: true,
                amount: true,
                currency: true,
                status: true,
                merchantId: true,
                paymentActorId: true,
                paymentType: true,
                expiresAt: true,
                environment: true,
                merchantCustomerRef: true,
                merchant: {
                    select: {
                        id: true,
                        userId: true,
                        isVerified: true,
                        kycStatus: true,
                        liveBalance: true,
                        testBalance: true,
                        tier: true,
                        providerRoutingMode: true,
                        preferredProvider: true,
                        enabledProviders: true,
                        adyenMerchantAccount: true,
                    },
                },
                riskScore: {
                    select: {
                        id: true,
                        score: true,
                        level: true,
                    },
                },
            };
            let paymentIntent = null;
            if (cachedMerchantUserId) {
                paymentIntent = await this.shardRouter.executeScoped(cachedMerchantUserId, async (db) => {
                    const found = await db.paymentIntent.findUnique({
                        where: { id: paymentIntentId },
                        select: selectShape,
                    });
                    if (!found)
                        return null;
                    return { ...found, merchantUserId: found.merchant.userId };
                });
                if (!paymentIntent) {
                    logger_1.Logger.warn("Cached payment intent locator was stale, falling back to global lookup", { paymentIntentId, cachedMerchantUserId });
                }
            }
            if (!paymentIntent) {
                paymentIntent = await this.shardRouter.executeGlobal(async (db) => {
                    const found = await db.paymentIntent.findUnique({
                        where: { id: paymentIntentId },
                        select: selectShape,
                    });
                    if (!found)
                        return null;
                    return { ...found, merchantUserId: found.merchant.userId };
                });
                if (paymentIntent) {
                    this.redis
                        .set(`payment:intent:${paymentIntentId}`, paymentIntent.merchantUserId, 86400)
                        .catch((err) => logger_1.Logger.warn("Failed to re-cache payment intent locator", {
                        paymentIntentId,
                        error: err.message,
                    }));
                }
            }
            mark("globalLookup");
            if (!paymentIntent)
                throw new Error("Payment intent not found");
            if (!paymentIntent.paymentActorId)
                throw new Error("Payment actor not found");
            const merchantAllowed = await this.redis.checkRateLimit(`rate:merchant:${paymentIntent.merchantId}:${pathEnvironment}:process`, 1000, 60);
            if (!merchantAllowed)
                throw new Error("Merchant rate limit exceeded");
            const merchantUserId = paymentIntent.merchantUserId;
            const merchantId = paymentIntent.merchantId;
            const intentEnv = paymentIntent.environment === "LIVE" ? "live" : "test";
            if (intentEnv !== pathEnvironment) {
                throw new Error(`Environment mismatch: intent is ${paymentIntent.environment}, request is ${pathEnvironment.toUpperCase()}`);
            }
            mark("countryLookup");
            const shouldRunRiskEngine = system_flag_guard_1.SystemFlagGuard.isRiskEngineEnabled();
            let finalRisk;
            if (shouldRunRiskEngine) {
                finalRisk = await risk_service_1.RiskScoringService.calculateRiskScore({
                    context: "TRANSACTION",
                    paymentIntentId,
                    paymentActorId: paymentIntent.paymentActorId,
                    amount: Number(paymentIntent.amount),
                    currency: paymentIntent.currency,
                    ipAddress,
                    userAgent,
                    country,
                    deviceFingerprint,
                    merchantTier: paymentIntent.merchant.tier,
                }, merchantUserId);
                logger_1.Logger.info("Phase 2 risk scoring completed", {
                    paymentIntentId,
                    riskScore: finalRisk.score,
                    riskLevel: finalRisk.level,
                    previousScore: paymentIntent.riskScore?.score,
                    previousLevel: paymentIntent.riskScore?.level,
                    isUpdate: !!paymentIntent.riskScore?.id,
                });
                this.eventService
                    .record(merchantUserId, {
                    paymentIntentId,
                    merchantId,
                    // correlationId,
                    // requestId,
                    type: prisma_1.PaymentEventType.RISK_COMPLETED,
                    source: prisma_1.PaymentEventSource.RISK_ENGINE,
                    status: finalRisk.level,
                    metadata: {
                        score: finalRisk.score,
                        recommendation: finalRisk.recommendation,
                        signals: finalRisk.signals,
                        rulesTriggered: finalRisk.rulesTriggered,
                    },
                })
                    .catch(() => { });
                logger_1.AuditLogger.audit("phase2.risk.scoring.completed", {
                    actor: "system",
                    actorType: "SYSTEM",
                    id: paymentIntentId,
                    riskScore: finalRisk.score,
                    riskLevel: finalRisk.level,
                    previousScore: paymentIntent.riskScore?.score,
                    previousLevel: paymentIntent.riskScore?.level,
                    isUpdate: !!paymentIntent.riskScore?.id,
                });
            }
            else {
                logger_1.Logger.warn("Risk engine disabled - skipping Phase 2 risk assessment", {
                    paymentIntentId,
                });
                finalRisk = {
                    score: 50,
                    level: "MEDIUM",
                    recommendation: "REVIEW",
                    signals: [],
                    summary: { total_signals: 0, critical_signals: 0, high_signals: 0 },
                    rulesTriggered: ["RISK_ENGINE_DISABLED"],
                };
            }
            mark("riskScoring");
            if (paymentIntent.status === prisma_1.PaymentIntentStatus.CANCELLED)
                throw new Error("Payment intent was cancelled");
            if (paymentIntent.expiresAt && paymentIntent.expiresAt < new Date()) {
                await this.shardRouter.executeScoped(merchantUserId, async (db) => db.paymentIntent.update({
                    where: { id: paymentIntentId },
                    data: { status: prisma_1.PaymentIntentStatus.EXPIRED },
                }));
                throw new Error("Payment intent has expired");
            }
            const amount = Number(paymentIntent.amount);
            const currency = paymentIntent.currency;
            const environment = paymentIntent.environment;
            const merchant = paymentIntent.merchant;
            const paymentActorId = paymentIntent.paymentActorId;
            const riskScore = finalRisk.score ?? 0;
            const riskLevel = finalRisk.level;
            const fee = amount * PaymentService.FEE_PERCENTAGE + PaymentService.FEE_FIXED;
            const netAmount = amount - fee;
            const [merchantMode, railType] = [
                environment_resolver_1.EnvironmentResolver.resolve(merchant),
                payment_router_1.PaymentRouter.route(merchant),
            ];
            if (merchantMode === merchant_mode_1.MerchantMode.SUSPENDED)
                throw new Error("Merchant account is suspended");
            if (environment === "LIVE") {
                if (merchantMode === merchant_mode_1.MerchantMode.TEST) {
                    throw new Error("Cannot process live payments in test mode");
                }
                if (!merchant.isVerified) {
                    throw new Error("Merchant not verified for live payments");
                }
            }
            if (railType === "LIMITED_REAL_RAILS" && environment === "LIVE") {
                const limits = await this.cacheService.getLimitedModeLimits();
                await limited_mode_guard_1.LimitedModeGuard.enforce(this.shardRouter, merchantUserId, merchantId, amount, limits);
            }
            if (environment === "LIVE" && simulation) {
                logger_1.SecurityLogger.suspiciousActivity("LIVE simulation attempt blocked", {
                    paymentIntentId: paymentIntentId,
                });
                throw new Error("Simulation not allowed in LIVE environment");
            }
            let gateway;
            if (environment === "TEST" && simulation) {
                gateway = await PaymentService.simulatePaymentGateway(amount, paymentMethod, {
                    forceOutcome: simulation.outcome,
                    forceFailureCode: simulation.failureCode,
                }, riskScore);
                gateway.provider = input.provider ?? prisma_2.PaymentProvider.STRIPE;
            }
            else if (environment === "TEST") {
                gateway = await PaymentService.simulatePaymentGateway(amount, paymentMethod, undefined, riskScore);
                gateway.provider = input.provider ?? prisma_2.PaymentProvider.STRIPE;
            }
            else if (environment === "LIVE" &&
                paymentMethod === prisma_1.PaymentMethod.CARD) {
                const merchantProviderContext = {
                    providerRoutingMode: merchant.providerRoutingMode,
                    preferredProvider: merchant.preferredProvider,
                    enabledProviders: merchant.enabledProviders,
                    adyenMerchantAccount: merchant.adyenMerchantAccount,
                };
                const selectedProvider = this.providerRegistry.selectProvider(merchantProviderContext, input.provider);
                if (selectedProvider === prisma_2.PaymentProvider.STRIPE &&
                    !input.stripePaymentMethodId) {
                    throw new Error("stripePaymentMethodId is required for live card payments via Stripe");
                }
                if (selectedProvider === prisma_2.PaymentProvider.ADYEN &&
                    !input.adyenPaymentMethod) {
                    throw new Error("adyenPaymentMethod is required for live card payments via Adyen");
                }
                this.eventService
                    .record(merchantUserId, {
                    paymentIntentId,
                    merchantId,
                    // correlationId,
                    // requestId,
                    type: prisma_1.PaymentEventType.PROVIDER_REQUEST,
                    source: prisma_1.PaymentEventSource.GATEWAY,
                    provider: selectedProvider,
                    metadata: { amount, currency },
                })
                    .catch(() => { });
                const processGuard = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                    return db.paymentIntent.updateMany({
                        where: {
                            id: paymentIntentId,
                            environment: prisma_1.Environment.LIVE,
                            status: {
                                in: [
                                    prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                                    prisma_1.PaymentIntentStatus.PROCESSING,
                                ],
                            },
                        },
                        data: {
                            status: prisma_1.PaymentIntentStatus.PROCESSING,
                        },
                    });
                });
                if (processGuard.count === 0) {
                    throw new Error("Payment intent is no longer available for processing");
                }
                const gatewayImpl = this.providerRegistry.get(selectedProvider);
                const chargeResult = await gatewayImpl.chargeCard({
                    amount,
                    currency,
                    // paymentMethodId: input.stripePaymentMethodId,
                    internalPaymentIntentId: paymentIntentId,
                    merchantId,
                    returnUrl: process.env.STRIPE_RETURN_URL,
                    offSession: input.offSession,
                    stripePaymentMethodId: input.stripePaymentMethodId,
                    adyenPaymentMethod: input.adyenPaymentMethod,
                    merchantAdyenAccount: merchant.adyenMerchantAccount ?? undefined,
                });
                const riskSnapshot = {
                    score: finalRisk.score,
                    level: finalRisk.level,
                    recommendation: finalRisk.recommendation,
                    signals: finalRisk.signals,
                    summary: finalRisk.summary,
                    rulesTriggered: finalRisk.rulesTriggered,
                };
                this.eventService
                    .record(merchantUserId, {
                    paymentIntentId,
                    merchantId,
                    // correlationId,
                    // requestId,
                    type: prisma_1.PaymentEventType.PROVIDER_RESPONSE,
                    source: prisma_1.PaymentEventSource.GATEWAY,
                    provider: selectedProvider,
                    providerRequestId: chargeResult.providerPaymentId,
                    status: chargeResult.status,
                    metadata: {
                        failureCode: chargeResult.failureCode,
                        failureReason: chargeResult.failureReason,
                    },
                })
                    .catch(() => { });
                if (chargeResult.status === "requires_action") {
                    await this.shardRouter.executeScoped(merchantUserId, (db) => db.paymentIntent.update({
                        where: { id: paymentIntentId },
                        data: {
                            stripePaymentIntentId: selectedProvider === prisma_2.PaymentProvider.STRIPE
                                ? chargeResult.providerPaymentId
                                : undefined,
                            adyenPspReference: selectedProvider === prisma_2.PaymentProvider.ADYEN
                                ? chargeResult.providerPaymentId
                                : undefined,
                            stripeClientSecret: chargeResult.clientSecret,
                            riskSnapshot: riskSnapshot,
                        },
                    }));
                    return {
                        status: "requires_action",
                        provider: selectedProvider,
                        clientSecret: chargeResult.clientSecret,
                        actionPayload: chargeResult.actionPayload,
                        stripePaymentIntentId: chargeResult.providerPaymentId,
                    };
                }
                let recommendedFallbackProvider = null;
                if (!chargeResult.success && chargeResult.retryableWithOtherProvider) {
                    recommendedFallbackProvider = this.providerRegistry.recommendFallback(merchantProviderContext, selectedProvider);
                }
                gateway = {
                    success: chargeResult.success,
                    failureCode: chargeResult.failureCode,
                    failureReason: chargeResult.failureReason,
                    stripePaymentIntentId: chargeResult.providerPaymentId,
                    stripeChargeId: chargeResult.chargeId,
                    provider: selectedProvider,
                    recommendedFallbackProvider,
                };
            }
            else {
                // Non-card LIVE rails (bank transfer, mobile money) are not wired to a
                // processor yet — flagged rather than faked. See integration notes.
                throw new Error(`Live ${paymentMethod} payments are not yet supported. Only CARD is live-enabled.`);
            }
            mark("gatewayCall");
            if ("status" in gateway &&
                gateway.status === "requires_action") {
                return gateway; // already the correctly-shaped early-return object
            }
            if (!gateway)
                throw new Error("Payment gateway was not executed");
            const transactionId = crypto_1.default.randomUUID();
            const gatewaySucceeded = !!gateway?.success;
            const blocked = finalRisk.level === prisma_1.RiskLevel.BLOCKED;
            const finalStatus = blocked
                ? prisma_1.PaymentIntentStatus.FAILED
                : gatewaySucceeded
                    ? prisma_1.PaymentIntentStatus.SUCCEEDED
                    : prisma_1.PaymentIntentStatus.FAILED;
            const now = new Date();
            if (blocked) {
                logger_1.SecurityLogger.suspiciousActivity("Payment blocked by Phase 2 risk scoring", {
                    paymentIntentId,
                    riskScore: finalRisk.score,
                    riskLevel: finalRisk.level,
                    recommendation: finalRisk.recommendation,
                    customerIp: ipAddress,
                });
                await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                    await db.paymentIntent.updateMany({
                        where: {
                            id: paymentIntentId,
                            status: {
                                in: [
                                    prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                                    prisma_1.PaymentIntentStatus.PROCESSING,
                                ],
                            },
                        },
                        data: { status: prisma_1.PaymentIntentStatus.FAILED, paymentMethod },
                    });
                });
                throw new Error("Payment blocked due to high risk");
            }
            const result = await this.shardRouter.executeScoped(merchantUserId, async (db) => db.$transaction(async (tx) => {
                const tUpdate0 = performance.now();
                const introUpdate = await tx.paymentIntent.updateMany({
                    where: {
                        id: paymentIntentId,
                        status: {
                            in: [
                                prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                                prisma_1.PaymentIntentStatus.PROCESSING,
                            ],
                        },
                    },
                    data: {
                        status: finalStatus,
                        paymentMethod,
                        capturedAt: gatewaySucceeded ? now : null,
                    },
                });
                logger_1.Logger.info("tx.updateMany", {
                    ms: performance.now() - tUpdate0,
                });
                if (introUpdate.count === 0) {
                    throw new Error("Payment intent not in a processable state");
                }
                const tCreate0 = performance.now();
                await tx.transaction.create({
                    data: {
                        id: transactionId,
                        paymentIntentId,
                        merchantId,
                        paymentActorId,
                        amount,
                        fee,
                        netAmount,
                        currency,
                        environment,
                        status: finalStatus,
                        paymentMethod,
                        paymentType: paymentIntent.paymentType,
                        cardLast4: paymentMethod === prisma_1.PaymentMethod.CARD ? cardLast4 : null,
                        cardBrand: paymentMethod === prisma_1.PaymentMethod.CARD ? cardBrand : null,
                        cardToken: paymentMethod === prisma_1.PaymentMethod.CARD ? cardToken : null,
                        senderBankName: paymentMethod === prisma_1.PaymentMethod.BANK_TRANSFER
                            ? senderBankName
                            : null,
                        senderAccountMasked: paymentMethod === prisma_1.PaymentMethod.BANK_TRANSFER
                            ? senderAccountLast4
                            : null,
                        failureReason: gatewaySucceeded
                            ? null
                            : gateway.failureReason,
                        failureCode: gatewaySucceeded ? null : gateway.failureCode,
                        ipAddress,
                        userAgent,
                        riskScore,
                        riskLevel,
                        metadata: {
                            riskSignals: finalRisk.signals,
                            riskSummary: finalRisk.summary,
                            riskRecommendation: finalRisk.recommendation,
                            scoringPhase: "phase2",
                            rulesTriggered: finalRisk.rulesTriggered,
                        },
                        stripeChargeId: gateway.stripeChargeId ?? null,
                        provider: gateway.provider ?? null,
                        providerChargeId: gateway.stripeChargeId ?? null,
                        createdAt: now,
                        processedAt: now,
                    },
                });
                logger_1.Logger.info("tx.transaction.create", {
                    ms: performance.now() - tCreate0,
                });
                if (gatewaySucceeded) {
                    const balanceField = this.getBalanceField(environment);
                    const tMerchant0 = performance.now();
                    const updatedMerchant = await tx.merchant.update({
                        where: { id: merchantId },
                        data: {
                            [balanceField]: { increment: netAmount },
                            updatedAt: now,
                        },
                        select: { [balanceField]: true },
                    });
                    logger_1.Logger.info("tx.merchant.update", {
                        ms: performance.now() - tMerchant0,
                    });
                    const balanceAfter = Number(updatedMerchant[balanceField]);
                    const balanceBefore = balanceAfter - netAmount;
                    const tLog0 = performance.now();
                    await tx.balanceLog.create({
                        data: {
                            merchantId,
                            amount: netAmount,
                            balanceBefore,
                            balanceAfter,
                            environment,
                            reason: `Payment received - Transaction ${transactionId}`,
                            createdAt: now,
                        },
                    });
                    logger_1.Logger.info("tx.balanceLog.create", {
                        ms: performance.now() - tLog0,
                    });
                    await tx.revenueLedgerEntry.create({
                        data: {
                            merchantId,
                            transactionId,
                            paymentIntentId,
                            environment,
                            currency,
                            grossAmount: amount,
                            feeAmount: fee,
                            netAmount,
                            entryType: prisma_1.RevenueLedgerEntryType.PAYMENT_FEE,
                            status: prisma_1.RevenueLedgerStatus.POSTED,
                            idempotencyKey: `payment-fee:${transactionId}`,
                            finalizedAt: now,
                            createdAt: now,
                        },
                    });
                    await this.eventService.recordInTx(tx, {
                        paymentIntentId,
                        transactionId,
                        merchantId,
                        type: prisma_1.PaymentEventType.BALANCE_UPDATED,
                        source: prisma_1.PaymentEventSource.SYSTEM,
                        metadata: { netAmount, balanceAfter },
                    });
                }
                await this.eventService.recordInTx(tx, {
                    paymentIntentId,
                    transactionId,
                    merchantId,
                    type: gatewaySucceeded
                        ? prisma_1.PaymentEventType.PAYMENT_SUCCEEDED
                        : prisma_1.PaymentEventType.PAYMENT_FAILED,
                    source: prisma_1.PaymentEventSource.SYSTEM,
                    status: finalStatus,
                    metadata: gatewaySucceeded
                        ? undefined
                        : {
                            failureReason: gateway.failureReason,
                            failureCode: gateway.failureCode,
                        },
                });
                return {
                    transactionId,
                    status: finalStatus,
                    environment,
                    amount,
                    fee,
                    netAmount,
                    intelligence: {
                        risk: {
                            score: finalRisk.score,
                            level: finalRisk.level,
                            recommendation: finalRisk.recommendation,
                            signals: finalRisk.signals,
                            summary: finalRisk.summary,
                            rulesTriggered: finalRisk.rulesTriggered,
                        },
                    },
                };
            }, { maxWait: 10000, timeout: 15000 }));
            mark("dbTransaction");
            if (paymentActorId) {
                this.actorService
                    .updateActorMetrics(merchantUserId, paymentActorId, amount, riskScore, gateway.success)
                    .catch((err) => logger_1.Logger.error("Failed to update actor metrics", {
                    error: err.message,
                    paymentActorId,
                }));
            }
            logger_1.AuditLogger.audit("payment.processed.success", {
                actor: "system",
                actorType: "SYSTEM",
                transactionId: result.transactionId,
                status: result.status,
                environment: result.environment,
                amount: result.amount,
            });
            logger_1.PaymentLogger.paymentCompleted(paymentIntentId, result.transactionId, result.amount);
            this.publishPaymentEventAsync(gateway, result, paymentIntentId, merchantId, paymentMethod, paymentIntent.merchantCustomerRef, currency, now).catch((err) => logger_1.Logger.error("Payment event publish dispatch failed", {
                error: err.message,
            }));
            mark("backgroundDispatched");
            logger_1.Logger.info("processPayment perf", {
                paymentIntentId,
                totalMs: Math.round(marks["backgroundDispatched"] * 100) / 100,
                deltasMs: {
                    flagCheck: Math.round(marks["flagCheck"] * 100) / 100,
                    lockAcquire: Math.round((marks["lockAcquire"] - marks["flagCheck"]) * 100) / 100,
                    countryAndLocatorLookup: Math.round((marks["countryAndLocatorLookup"] - marks["lockAcquire"]) * 100) / 100,
                    globalLookup: Math.round((marks["globalLookup"] - marks["countryAndLocatorLookup"]) * 100) / 100,
                    countryLookup: Math.round((marks["countryLookup"] - marks["globalLookup"]) * 100) /
                        100,
                    riskScoring: Math.round((marks["riskScoring"] - marks["countryLookup"]) * 100) /
                        100,
                    gatewayCall: Math.round((marks["gatewayCall"] - marks["riskScoring"]) * 100) /
                        100,
                    dbTransaction: Math.round((marks["dbTransaction"] - marks["gatewayCall"]) * 100) /
                        100,
                    backgroundDispatched: Math.round((marks["backgroundDispatched"] - marks["dbTransaction"]) * 100) / 100,
                },
            });
            const isLive = result.environment === "LIVE";
            const safeResult = {
                ...result,
                provider: gateway.provider ?? null,
                recommendedFallbackProvider: gateway.recommendedFallbackProvider ?? null,
                failureReason: result.status === "FAILED"
                    ? isLive
                        ? "Payment could not be completed"
                        : gateway.failureReason
                    : null,
                failureCode: result.status === "FAILED"
                    ? isLive
                        ? payment_types_1.PaymentFailureCode.GATEWAY_ERROR
                        : gateway.failureCode
                    : null,
            };
            return safeResult;
        }
        catch (error) {
            logger_1.Logger.error("Payment processing failed", {
                paymentIntentId,
                error: error.message,
                stack: error.stack,
            });
            throw error;
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    async publishPaymentEventAsync(gateway, result, paymentIntentId, merchantId, paymentMethod, merchantCustomerRef, currency, now) {
        const shouldPublishEvents = system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
        if (!shouldPublishEvents || !this.kafka) {
            if (shouldPublishEvents) {
                logger_1.Logger.warn("Webhooks enabled but Kafka producer unavailable — skipping publish");
            }
            return;
        }
        try {
            if (gateway.success) {
                await this.kafka.publishPaymentSucceeded(result.transactionId, paymentIntentId, merchantId, {
                    amount: result.amount,
                    netAmount: result.netAmount,
                    currency,
                    paymentMethod,
                    merchantCustomerRef,
                    environment: result.environment,
                    processedAt: now,
                });
                logger_1.Logger.info("Payment succeeded event published", {
                    transactionId: result.transactionId,
                });
            }
            else {
                await this.kafka.publishPaymentFailed(paymentIntentId, merchantId, gateway.failureReason || "Payment failed", {
                    transactionId: result.transactionId,
                    amount: result.amount,
                    currency,
                    failureCode: gateway.failureCode,
                    environment: result.environment,
                });
                logger_1.Logger.info("Payment failed event published", {
                    paymentIntentId,
                    transactionId: result.transactionId,
                });
            }
        }
        catch (kafkaError) {
            logger_1.Logger.error("Failed to publish payment event", {
                error: kafkaError.message,
                transactionId: result.transactionId,
            });
        }
    }
    async finalizePaymentOutcome(params) {
        const { paymentIntentId, merchantUserId, merchantId, paymentActorId, amount, fee, netAmount, currency, environment, paymentMethod, outcome, finalRisk, provider, stripeChargeId, stripePaymentIntentId, failureReason, failureCode, clearRiskSnapshot = true, actor = "system", actorType = "SYSTEM", } = params;
        const transactionId = outcome === "CANCELED" ? null : crypto_1.default.randomUUID();
        const gatewaySucceeded = outcome === "SUCCEEDED";
        const finalStatus = outcome === "SUCCEEDED"
            ? prisma_1.PaymentIntentStatus.SUCCEEDED
            : outcome === "CANCELED"
                ? prisma_1.PaymentIntentStatus.CANCELLED
                : prisma_1.PaymentIntentStatus.FAILED;
        const now = new Date();
        const result = await this.shardRouter.executeScoped(merchantUserId, (db) => db.$transaction(async (tx) => {
            const introUpdate = await tx.paymentIntent.updateMany({
                where: {
                    id: paymentIntentId,
                    status: {
                        in: [
                            prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                            prisma_1.PaymentIntentStatus.PROCESSING,
                        ],
                    },
                },
                data: {
                    status: finalStatus,
                    ...(paymentMethod ? { paymentMethod } : {}),
                    capturedAt: gatewaySucceeded ? now : null,
                    ...(clearRiskSnapshot ? { riskSnapshot: prisma_1.Prisma.JsonNull } : {}),
                    stripeClientSecret: null,
                    ...(outcome === "CANCELED" ? { cancelledAt: now } : {}),
                },
            });
            if (introUpdate.count === 0) {
                // already finalized — expected on a duplicate webhook delivery
                return { alreadyFinalized: true };
            }
            if (outcome !== "CANCELED") {
                await tx.transaction.create({
                    data: {
                        id: transactionId,
                        paymentIntentId,
                        merchantId,
                        paymentActorId,
                        amount,
                        fee,
                        netAmount,
                        currency,
                        environment,
                        status: outcome === "SUCCEEDED"
                            ? prisma_1.TransactionStatus.SUCCEEDED
                            : prisma_1.TransactionStatus.FAILED,
                        paymentMethod: paymentMethod,
                        stripeChargeId: stripeChargeId ?? null,
                        provider: provider ?? prisma_2.PaymentProvider.STRIPE,
                        providerChargeId: stripeChargeId ?? null,
                        failureReason: outcome === "FAILED" ? (failureReason ?? null) : null,
                        failureCode: outcome === "FAILED" ? (failureCode ?? null) : null,
                        riskScore: finalRisk.score ?? 0,
                        riskLevel: finalRisk.level,
                        metadata: {
                            riskSignals: finalRisk.signals,
                            riskSummary: finalRisk.summary,
                        },
                        createdAt: now,
                        processedAt: now,
                    },
                });
            }
            if (gatewaySucceeded) {
                const balanceField = this.getBalanceField(environment);
                const updatedMerchant = await tx.merchant.update({
                    where: { id: merchantId },
                    data: { [balanceField]: { increment: netAmount }, updatedAt: now },
                    select: { [balanceField]: true },
                });
                const balanceAfter = Number(updatedMerchant[balanceField]);
                await tx.balanceLog.create({
                    data: {
                        merchantId,
                        amount: netAmount,
                        balanceBefore: balanceAfter - netAmount,
                        balanceAfter,
                        environment,
                        reason: `Payment received - Transaction ${transactionId}`,
                        createdAt: now,
                    },
                });
                await tx.revenueLedgerEntry.create({
                    data: {
                        merchantId,
                        transactionId: transactionId,
                        paymentIntentId,
                        environment,
                        currency,
                        grossAmount: amount,
                        feeAmount: fee,
                        netAmount,
                        entryType: prisma_1.RevenueLedgerEntryType.PAYMENT_FEE,
                        status: prisma_1.RevenueLedgerStatus.POSTED,
                        idempotencyKey: `payment-fee:${transactionId}`,
                        finalizedAt: now,
                        createdAt: now,
                    },
                });
                await this.eventService.recordInTx(tx, {
                    paymentIntentId,
                    transactionId: transactionId,
                    merchantId,
                    type: prisma_1.PaymentEventType.BALANCE_UPDATED,
                    source: prisma_1.PaymentEventSource.SYSTEM,
                    metadata: { netAmount, balanceAfter },
                });
            }
            const eventType = outcome === "SUCCEEDED"
                ? prisma_1.PaymentEventType.PAYMENT_SUCCEEDED
                : outcome === "CANCELED"
                    ? prisma_1.PaymentEventType.PAYMENT_CANCELED
                    : prisma_1.PaymentEventType.PAYMENT_FAILED;
            await this.eventService.recordInTx(tx, {
                paymentIntentId,
                ...(transactionId ? { transactionId } : {}),
                merchantId,
                type: eventType,
                status: finalStatus,
                source: prisma_1.PaymentEventSource.API,
                metadata: gatewaySucceeded
                    ? undefined
                    : { failureReason, failureCode },
            });
            return {
                alreadyFinalized: false,
                transactionId,
                status: finalStatus,
            };
        }));
        if (!result.alreadyFinalized && outcome === "CANCELED") {
            logger_1.AuditLogger.audit("payment.intent.cancelled", {
                actor,
                actorType,
                paymentIntentId,
                merchantId,
                environment,
                ...(stripePaymentIntentId ? { stripePaymentIntentId } : {}),
            });
            if (system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled() && this.kafka) {
                try {
                    await this.kafka.publishPaymentCancelled(paymentIntentId, merchantId, {
                        environment,
                    });
                    logger_1.Logger.info("Payment intent cancelled event published", {
                        paymentIntentId,
                    });
                }
                catch (kafkaError) {
                    logger_1.Logger.error("Failed to publish cancel payment intent event", {
                        error: kafkaError.message,
                        paymentIntentId,
                    });
                }
            }
            else {
                logger_1.Logger.info("Event publishing disabled - skipping", {
                    paymentIntentId,
                });
            }
        }
        return result;
    }
    /**
     * emergency path for the cancel-race described above. There is
     * deliberately no Transaction/Refund row created here — the normal
     * ledger flow requires a Transaction to anchor a Refund to, and creating
     * one retroactively would misrepresent when the payment actually
     * happened relative to when we told the customer it was canceled. This
     * refunds the money and creates a loud audit trail instead. If you need
     * full financial reconciliation for this specific edge case (as opposed
     * to just "money didn't get stuck"), that likely wants a dedicated
     * "orphaned payment" table — not built here, since it's a real design
     * decision about how you want to represent this in your ledger, not
     * something to invent silently.
     */
    async handleLateAdyenAuthorisationAfterCancellation(intent, pspReference) {
        logger_1.Logger.error("CRITICAL: Adyen authorized a payment after its intent was already CANCELLED locally — issuing an emergency refund", {
            paymentIntentId: intent.id,
            pspReference,
            merchantId: intent.merchant.id,
        });
        if (!intent.merchant.adyenMerchantAccount) {
            logger_1.Logger.error("Cannot issue emergency refund — merchant has no Adyen account on file. MANUAL INTERVENTION REQUIRED.", { paymentIntentId: intent.id, pspReference });
            logger_1.AuditLogger.audit("payment.adyen.late_authorization_unrecoverable", {
                actor: "adyen_webhook",
                actorType: "SYSTEM",
                paymentIntentId: intent.id,
                merchantId: intent.merchant.id,
                metadata: { pspReference, reason: "no_adyen_merchant_account" },
            });
            return;
        }
        try {
            const gatewayImpl = this.providerRegistry.get(prisma_2.PaymentProvider.ADYEN);
            const refundResult = await gatewayImpl.refund({
                providerChargeId: pspReference,
                amount: Number(intent.amount),
                currency: intent.currency,
                idempotencyKey: `late-cancel-refund:${intent.id}`,
                reason: "requested_by_customer",
                merchantAdyenAccount: intent.merchant.adyenMerchantAccount,
            });
            await this.shardRouter
                .executeScoped(intent.merchant.userId, (db) => db.adyenEmergencyRefund.create({
                data: {
                    paymentIntentId: intent.id,
                    merchantId: intent.merchant.id,
                    pspReference,
                    amount: intent.amount,
                    currency: intent.currency,
                    refundSuccess: refundResult.success,
                    providerRefundId: refundResult.providerRefundId || null,
                    failureReason: refundResult.failureReason || null,
                },
            }))
                .catch((err) => {
                logger_1.Logger.error("Failed to record AdyenEmergencyRefund ledger row", {
                    paymentIntentId: intent.id,
                    error: err.message,
                });
            });
            logger_1.AuditLogger.audit("payment.adyen.late_authorization_refunded", {
                actor: "adyen_webhook",
                actorType: "SYSTEM",
                paymentIntentId: intent.id,
                merchantId: intent.merchant.id,
                metadata: {
                    pspReference,
                    refundSuccess: refundResult.success,
                    refundStatus: refundResult.status,
                    providerRefundId: refundResult.providerRefundId,
                },
            });
            if (!refundResult.success) {
                logger_1.Logger.error("Emergency refund for late Adyen authorization FAILED — MANUAL INTERVENTION REQUIRED", {
                    paymentIntentId: intent.id,
                    pspReference,
                    failureReason: refundResult.failureReason,
                });
            }
        }
        catch (err) {
            logger_1.Logger.error("Emergency refund for late Adyen authorization threw — MANUAL INTERVENTION REQUIRED", { paymentIntentId: intent.id, pspReference, error: err.message });
            logger_1.AuditLogger.audit("payment.adyen.late_authorization_refund_error", {
                actor: "adyen_webhook",
                actorType: "SYSTEM",
                paymentIntentId: intent.id,
                merchantId: intent.merchant.id,
                metadata: { pspReference, error: err.message },
            });
        }
    }
    async handleAdyenAuthorisationWebhook(params) {
        const claimKey = `webhook:adyen:event:${params.adyenEventId}`;
        const claimed = await this.redis.acquireLock(claimKey, 60 * 60 * 24);
        if (!claimed) {
            logger_1.Logger.info("Duplicate Adyen webhook event, already processed/claimed", {
                adyenEventId: params.adyenEventId,
            });
            return;
        }
        const intent = await this.shardRouter.executeGlobal((db) => db.paymentIntent.findUnique({
            where: { id: params.merchantReference },
            include: {
                merchant: {
                    select: { id: true, userId: true, adyenMerchantAccount: true },
                },
            },
        }));
        if (!intent) {
            logger_1.Logger.error("Adyen webhook referenced unknown payment intent", {
                merchantReference: params.merchantReference,
                pspReference: params.pspReference,
            });
            return;
        }
        // race: cancelPaymentIntent already marked this CANCELLED, but Adyen's
        // cancel request lost the race against the shopper completing the
        // challenge. Money was captured at Adyen despite our local state saying
        // otherwise. finalizePaymentOutcome's conditional update would silently
        // no-op here (intent isn't in REQUIRES_CONFIRMATION/PROCESSING anymore),
        // so normal finalization is skipped entirely and we force an immediate
        // refund instead, since the customer was already told it was canceled.
        if (params.success && intent.status === prisma_1.PaymentIntentStatus.CANCELLED) {
            await this.handleLateAdyenAuthorisationAfterCancellation(intent, params.pspReference);
            return;
        }
        this.eventService
            .record(intent.merchant.userId, {
            paymentIntentId: intent.id,
            merchantId: intent.merchant.id,
            type: prisma_1.PaymentEventType.WEBHOOK_RECEIVED,
            source: prisma_1.PaymentEventSource.WEBHOOK,
            provider: "ADYEN",
            providerEventId: params.pspReference,
            status: params.success
                ? "AUTHORISATION_SUCCESS"
                : "AUTHORISATION_FAILED",
        })
            .catch(() => { });
        const outcome = params.success
            ? "SUCCEEDED"
            : "FAILED";
        const riskSnapshotMissing = intent.riskSnapshot == null;
        const finalRisk = intent.riskSnapshot ?? {
            score: 50,
            level: prisma_1.RiskLevel.MEDIUM,
            recommendation: "REVIEW",
            signals: [],
            summary: {},
            rulesTriggered: ["RISK_SNAPSHOT_MISSING"],
        };
        if (riskSnapshotMissing) {
            logger_1.Logger.warn("Finalizing Adyen webhook with no persisted risk snapshot — using fallback score, not a real assessment", { paymentIntentId: intent.id, pspReference: params.pspReference });
        }
        const amount = Number(intent.amount);
        const fee = amount * PaymentService.FEE_PERCENTAGE + PaymentService.FEE_FIXED;
        const netAmount = amount - fee;
        const result = await this.finalizePaymentOutcome({
            paymentIntentId: intent.id,
            merchantUserId: intent.merchant.userId,
            merchantId: intent.merchant.id,
            paymentActorId: intent.paymentActorId,
            amount,
            fee,
            netAmount,
            currency: intent.currency,
            environment: intent.environment,
            paymentMethod: prisma_1.PaymentMethod.CARD,
            outcome,
            finalRisk,
            provider: prisma_2.PaymentProvider.ADYEN,
            stripeChargeId: params.pspReference,
            stripePaymentIntentId: params.pspReference,
            failureReason: outcome === "FAILED" ? params.refusalReason : null,
            failureCode: outcome === "FAILED" ? payment_types_1.PaymentFailureCode.GATEWAY_ERROR : null,
            actor: "adyen_webhook",
            actorType: "SYSTEM",
        });
        if (!result.alreadyFinalized) {
            logger_1.AuditLogger.audit("payment.processed.webhook", {
                actor: "adyen_webhook",
                actorType: "SYSTEM",
                paymentIntentId: intent.id,
                status: outcome,
            });
        }
        if (intent.subscriptionId && this.kafka) {
            this.kafka
                .publishPaymentIntentFinalized(intent.id, intent.subscriptionId, intent.merchant.id, intent.merchant.userId, outcome)
                .catch((err) => logger_1.Logger.error("Failed to publish payment.intent.finalized", {
                error: err.message,
                paymentIntentId: intent.id,
                subscriptionId: intent.subscriptionId,
            }));
        }
    }
    async handleStripeWebhookEvent(event) {
        if (event.type !== "payment_intent.succeeded" &&
            event.type !== "payment_intent.payment_failed" &&
            event.type !== "payment_intent.canceled") {
            return; // ignore other event types for now — see notes below
        }
        const claimKey = `webhook:stripe:event:${event.id}`;
        const claimed = await this.redis.acquireLock(claimKey, 60 * 60 * 24);
        if (!claimed) {
            logger_1.Logger.info("Duplicate Stripe webhook event, already processed/claimed", {
                stripeEventId: event.id,
                eventType: event.type,
            });
            return;
        }
        const pi = event.data.object;
        const internalId = pi.metadata?.ebinumPaymentIntentId;
        if (!internalId) {
            logger_1.Logger.warn("Stripe webhook missing ebinumPaymentIntentId metadata", {
                stripeId: pi.id,
            });
            return;
        }
        const intent = await this.shardRouter.executeGlobal((db) => db.paymentIntent.findUnique({
            where: { id: internalId },
            include: { merchant: { select: { id: true, userId: true } } },
        }));
        if (!intent) {
            logger_1.Logger.error("Webhook referenced unknown payment intent", {
                internalId,
                stripeId: pi.id,
            });
            return;
        }
        this.eventService
            .record(intent.merchant.userId, {
            paymentIntentId: intent.id,
            merchantId: intent.merchant.id,
            type: prisma_1.PaymentEventType.WEBHOOK_RECEIVED,
            source: prisma_1.PaymentEventSource.WEBHOOK,
            provider: "STRIPE",
            providerEventId: event.id,
            status: event.type,
        })
            .catch(() => { });
        const charge = pi.latest_charge;
        const outcome = event.type === "payment_intent.succeeded"
            ? "SUCCEEDED"
            : event.type === "payment_intent.canceled"
                ? "CANCELED"
                : "FAILED";
        const riskSnapshotMissing = intent.riskSnapshot == null;
        const finalRisk = intent.riskSnapshot ?? {
            score: 50,
            level: prisma_1.RiskLevel.MEDIUM,
            recommendation: "REVIEW",
            signals: [],
            summary: {},
            rulesTriggered: ["RISK_SNAPSHOT_MISSING"],
        };
        if (riskSnapshotMissing) {
            logger_1.Logger.warn("Finalizing payment webhook with no persisted risk snapshot — using fallback score, not a real assessment", {
                paymentIntentId: intent.id,
                stripeEventId: event.id,
                eventType: event.type,
            });
            logger_1.AuditLogger.audit("payment.webhook.risk_snapshot_missing", {
                actor: "stripe_webhook",
                actorType: "SYSTEM",
                paymentIntentId: intent.id,
                environment: intent.environment,
            });
        }
        const amount = Number(intent.amount);
        const fee = amount * PaymentService.FEE_PERCENTAGE + PaymentService.FEE_FIXED;
        const netAmount = amount - fee;
        const result = await this.finalizePaymentOutcome({
            paymentIntentId: intent.id,
            merchantUserId: intent.merchant.userId,
            merchantId: intent.merchant.id,
            paymentActorId: intent.paymentActorId,
            amount: Number(intent.amount),
            fee: Number(intent.amount) * PaymentService.FEE_PERCENTAGE +
                PaymentService.FEE_FIXED,
            netAmount,
            currency: intent.currency,
            environment: intent.environment,
            paymentMethod: prisma_1.PaymentMethod.CARD,
            outcome,
            finalRisk,
            provider: prisma_2.PaymentProvider.STRIPE,
            stripeChargeId: typeof charge === "string" ? charge : charge?.id,
            stripePaymentIntentId: pi.id,
            failureReason: outcome === "FAILED" ? pi.last_payment_error?.message : null,
            failureCode: outcome === "FAILED" ? payment_types_1.PaymentFailureCode.GATEWAY_ERROR : null,
            actor: "stripe_webhook",
            actorType: "SYSTEM",
        });
        if (!result.alreadyFinalized && outcome !== "CANCELED") {
            logger_1.AuditLogger.audit("payment.processed.webhook", {
                actor: "stripe_webhook",
                actorType: "SYSTEM",
                paymentIntentId: intent.id,
                status: outcome,
            });
        }
        if (intent.subscriptionId && this.kafka) {
            this.kafka
                .publishPaymentIntentFinalized(intent.id, intent.subscriptionId, intent.merchant.id, intent.merchant.userId, outcome)
                .catch((err) => logger_1.Logger.error("Failed to publish payment.intent.finalized", {
                error: err.message,
                paymentIntentId: intent.id,
                subscriptionId: intent.subscriptionId,
            }));
        }
    }
    async updateProviderSettings(merchantId, merchantUserId, input) {
        if (input.enabledProviders) {
            if (input.enabledProviders.length === 0) {
                throw new Error("At least one provider must remain enabled");
            }
            for (const p of input.enabledProviders) {
                if (!this.providerRegistry.isRegistered(p)) {
                    throw new Error(`${p} is not available on this platform`);
                }
                if (!system_flag_guard_1.SystemFlagGuard.isProviderEnabled(p)) {
                    throw new Error(`${p} is currently disabled by the platform`);
                }
            }
            const hasPayoutCapableProvider = input.enabledProviders.some((p) => this.providerRegistry.get(p).supportsPayouts);
            if (!hasPayoutCapableProvider) {
                throw new Error("At least one enabled provider must support payouts — " +
                    "your selection would let you accept payments with no way to withdraw funds");
            }
        }
        if (input.providerRoutingMode === prisma_1.RoutingMode.MANUAL &&
            input.preferredProvider === undefined &&
            !input.enabledProviders) {
            throw new Error("preferredProvider is required when switching to MANUAL routing");
        }
        if (input.preferredProvider &&
            input.enabledProviders &&
            !input.enabledProviders.includes(input.preferredProvider)) {
            throw new Error("preferredProvider must be one of enabledProviders");
        }
        return this.shardRouter.executeScoped(merchantUserId, (db) => db.merchant.update({
            where: { id: merchantId },
            data: {
                ...(input.providerRoutingMode && {
                    providerRoutingMode: input.providerRoutingMode,
                }),
                ...(input.preferredProvider !== undefined && {
                    preferredProvider: input.preferredProvider,
                }),
                ...(input.enabledProviders && {
                    enabledProviders: input.enabledProviders,
                }),
            },
            select: {
                providerRoutingMode: true,
                preferredProvider: true,
                enabledProviders: true,
                adyenMerchantAccount: true,
            },
        }));
    }
    async getProviderSettings(merchantId, merchantUserId) {
        const merchant = await this.shardRouter.executeScoped(merchantUserId, (db) => db.merchant.findUnique({
            where: { id: merchantId },
            select: {
                providerRoutingMode: true,
                preferredProvider: true,
                enabledProviders: true,
                adyenMerchantAccount: true,
            },
        }));
        if (!merchant)
            throw new Error("Merchant not found");
        logger_1.Logger.info("provider-settings debug", {
            stripeRegistered: this.providerRegistry.isRegistered(prisma_2.PaymentProvider.STRIPE),
            stripeFlagEnabled: system_flag_guard_1.SystemFlagGuard.isProviderEnabled(prisma_2.PaymentProvider.STRIPE),
            registeredProviders: this.providerRegistry.registeredProviders(),
        });
        const availableProviders = [
            prisma_2.PaymentProvider.STRIPE,
            prisma_2.PaymentProvider.ADYEN,
        ].filter((p) => this.providerRegistry.isRegistered(p) &&
            system_flag_guard_1.SystemFlagGuard.isProviderEnabled(p) &&
            (p !== prisma_2.PaymentProvider.ADYEN || !!merchant.adyenMerchantAccount));
        return { ...merchant, availableProviders };
    }
    // ==================== HELPERS ====================
    async getPublicPaymentIntent(id, pathEnvironment) {
        const merchantUserId = await this.redis.get(`payment:intent:${id}`);
        if (!merchantUserId) {
            return null;
        }
        const intent = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
            return db.paymentIntent.findFirst({
                where: {
                    id,
                },
                select: {
                    id: true,
                    amount: true,
                    currency: true,
                    status: true,
                    description: true,
                    expiresAt: true,
                    environment: true,
                    paymentType: true,
                    isInitialSubscriptionPayment: true,
                    merchant: {
                        select: {
                            businessName: true,
                        },
                    },
                    riskScore: {
                        select: {
                            score: true,
                            level: true,
                        },
                    },
                    subscription: {
                        select: {
                            id: true,
                            amount: true,
                            currency: true,
                            interval: true,
                            status: true,
                            nextBillingDate: true,
                            trialStartDate: true,
                            trialEndDate: true,
                            plan: {
                                select: {
                                    id: true,
                                    name: true,
                                    description: true,
                                    amount: true,
                                    currency: true,
                                    interval: true,
                                    setupFee: true,
                                    trialPeriodDays: true,
                                    features: true,
                                },
                            },
                        },
                    },
                },
            });
        });
        if (!intent) {
            return null;
        }
        const intentEnv = intent.environment === "LIVE" ? "live" : "test";
        if (intentEnv !== pathEnvironment) {
            throw new Error("Environment mismatch");
        }
        return {
            id: intent.id,
            amount: Number(intent.amount),
            currency: intent.currency,
            status: intent.status,
            description: intent.description,
            expiresAt: intent.expiresAt,
            paymentType: intent.paymentType,
            isInitialSubscriptionPayment: intent.isInitialSubscriptionPayment,
            merchant: intent.merchant,
            riskAnalysis: {
                score: intent.riskScore?.score,
                level: intent.riskScore?.level,
            },
            subscription: intent.paymentType === "RECURRING" && intent.subscription
                ? {
                    id: intent.subscription.id,
                    amount: Number(intent.subscription.amount),
                    currency: intent.subscription.currency,
                    interval: intent.subscription.interval,
                    status: intent.subscription.status,
                    nextBillingDate: intent.subscription.nextBillingDate,
                    trialStartDate: intent.subscription.trialStartDate,
                    trialEndDate: intent.subscription.trialEndDate,
                    plan: intent.subscription.plan
                        ? {
                            id: intent.subscription.plan.id,
                            name: intent.subscription.plan.name,
                            description: intent.subscription.plan.description,
                            amount: Number(intent.subscription.plan.amount),
                            currency: intent.subscription.plan.currency,
                            interval: intent.subscription.plan.interval,
                            setupFee: intent.subscription.plan.setupFee
                                ? Number(intent.subscription.plan.setupFee)
                                : null,
                            trialPeriodDays: intent.subscription.plan.trialPeriodDays,
                            features: intent.subscription.plan.features,
                        }
                        : null,
                }
                : null,
        };
    }
    static async simulatePaymentGateway(amount, method, options, riskScore) {
        const latency = Number(process.env.SIMULATED_GATEWAY_LATENCY_MS ?? "0");
        if (latency > 0) {
            await new Promise((resolve) => setTimeout(resolve, latency));
        }
        const failureMessages = {
            [payment_types_1.PaymentFailureCode.INSUFFICIENT_FUNDS]: "The account has insufficient funds.",
            [payment_types_1.PaymentFailureCode.CARD_DECLINED]: "The card was declined by the issuing bank.",
            [payment_types_1.PaymentFailureCode.INVALID_CARD]: "The card details provided are invalid.",
            [payment_types_1.PaymentFailureCode.EXPIRED_CARD]: "The card has expired.",
            [payment_types_1.PaymentFailureCode.NETWORK_ERROR]: "A network error occurred while processing the payment.",
            [payment_types_1.PaymentFailureCode.FRAUD_SUSPECTED]: "The payment was declined because fraud was suspected.",
            [payment_types_1.PaymentFailureCode.RISK_BLOCKED]: "The payment was blocked by the payment risk engine.",
            [payment_types_1.PaymentFailureCode.GATEWAY_ERROR]: "The payment gateway encountered an unexpected error.",
        };
        // Force success
        if (options?.forceOutcome === "success") {
            return {
                success: true,
            };
        }
        // Force failure
        if (options?.forceOutcome === "fail") {
            const failureCode = options.forceFailureCode ?? payment_types_1.PaymentFailureCode.GATEWAY_ERROR;
            return {
                success: false,
                failureCode,
                failureReason: failureMessages[failureCode],
            };
        }
        // Default failure probability
        let failureRate = 0.05;
        if (riskScore !== undefined) {
            if (riskScore > 80) {
                failureRate = 0.3;
            }
            else if (riskScore > 60) {
                failureRate = 0.15;
            }
            else if (riskScore > 40) {
                failureRate = 0.1;
            }
        }
        // Random failure
        if (Math.random() < failureRate) {
            const failures = [
                payment_types_1.PaymentFailureCode.INSUFFICIENT_FUNDS,
                payment_types_1.PaymentFailureCode.CARD_DECLINED,
                payment_types_1.PaymentFailureCode.INVALID_CARD,
                payment_types_1.PaymentFailureCode.EXPIRED_CARD,
                payment_types_1.PaymentFailureCode.NETWORK_ERROR,
                payment_types_1.PaymentFailureCode.FRAUD_SUSPECTED,
                payment_types_1.PaymentFailureCode.RISK_BLOCKED,
                payment_types_1.PaymentFailureCode.GATEWAY_ERROR,
            ];
            const failureCode = failures[Math.floor(Math.random() * failures.length)];
            return {
                success: false,
                failureCode,
                failureReason: failureMessages[failureCode],
            };
        }
        // Success
        return {
            success: true,
        };
    }
    isPrivateOrLoopback(ip) {
        return (ip === "127.0.0.1" ||
            ip === "::1" ||
            ip.startsWith("::ffff:127.") ||
            ip.startsWith("10.") ||
            ip.startsWith("192.168.") ||
            /^172\.(1[6-9]|2\d|3[01])\./.test(ip));
    }
    async getCachedCountryFromIP(ip) {
        if (!ip || this.isPrivateOrLoopback(ip))
            return undefined;
        const cacheKey = `ip:country:${ip}`;
        const cached = await this.redis.getCache(cacheKey);
        if (cached !== null && cached !== undefined) {
            return cached === "__none__" ? undefined : cached;
        }
        const country = await PaymentService.getCountryFromIP(ip);
        // cache positive results long (rarely changes), negative results short
        // (retry sooner in case it was a transient ipinfo.io failure)
        await this.redis.cache(cacheKey, country ?? "__none__", country ? 86400 : 300);
        return country;
    }
    static async getCountryFromIP(ip) {
        if (!ip)
            return undefined;
        const token = process.env.IPINFO_TOKEN;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        try {
            const res = await fetch(`https://ipinfo.io/${ip}/json${token ? `?token=${token}` : ""}`, { signal: controller.signal });
            const info = await res.json();
            const countryCode = info.country?.toUpperCase();
            if (!countryCode)
                return undefined;
            if (Object.values(country_config_1.SupportedCountry).includes(countryCode)) {
                return countryCode;
            }
            return undefined;
        }
        catch (err) {
            logger_1.Logger.warn("getCountryFromIP failed or timed out", {
                ip,
                error: err.message,
            });
            return undefined;
        }
        finally {
            clearTimeout(timer);
        }
    }
}
exports.PaymentService = PaymentService;
PaymentService.FEE_PERCENTAGE = 0.029;
PaymentService.FEE_FIXED = 0.3;
PaymentService.INTENT_EXPIRY_MINUTES = 60;
