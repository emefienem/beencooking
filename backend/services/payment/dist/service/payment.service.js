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
// import { WebhookService } from "@shared/domain/webhook/webhook.service";
const velocity_check_1 = require("../cache/velocity-check");
const cache_service_1 = require("../cache/cache.service");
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
class PaymentService {
    constructor(shardRouter, redis, kafka) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.kafka = kafka;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
        this.actorService = new payment_actor_service_1.PaymentActorService(shardRouter, redis);
        risk_service_1.RiskScoringService.initialize(shardRouter, redis);
        // WebhookService.initialize(shardRouter, redis);
        system_flag_guard_1.SystemFlagGuard.initialize();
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
        const { merchantId, amount, description, ipAddress, deviceFingerprint, userAgent, bankAccountNumber, senderName, merchantCustomerRef, metadata, } = input;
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
        const paymentIntent = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const tScope0 = performance.now();
            const merchant = await this.cacheService.getMerchant(merchantId);
            if (!merchant)
                throw new Error(`Merchant not found: ${merchantId}`);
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
                    amount: new library_1.Decimal(amount),
                    currency,
                    description: description || "",
                    metadata: metadata ?? {},
                    status: prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                    environment,
                    expiresAt,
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
        const flags = {
            risk: system_flag_guard_1.SystemFlagGuard.isRiskEngineEnabled(),
            webhooks: system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled(),
        };
        this.runBackgroundPostCreate(paymentIntent.id, paymentActorId, merchantUserId, merchantId, amount, paymentIntent.currency, environment, flags, ipAddress, customerCountry, deviceFingerprint, merchantCustomerRef).catch((err) => logger_1.Logger.error("post-create background work failed", {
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
    quickRiskEstimate(amount, country) {
        // pure in-memory logic, zero I/O — a coarse pre-screen only
        const score = amount >= 200000 ? 60 : amount >= 50000 ? 35 : 10;
        return {
            score,
            level: score >= 60 ? "MEDIUM" : "LOW",
            recommendation: "APPROVE",
            signals: [],
        };
    }
    async runBackgroundPostCreate(paymentIntentId, paymentActorId, merchantUserId, merchantId, amount, currency, environment, flags, ipAddress, country, deviceFingerprint, merchantCustomerRef) {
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
        const lock = await this.redis.acquireLock(lockKey, 30); // 30 sec lock
        mark("lockAcquire");
        if (!lock)
            throw new Error("Intent already locked");
        try {
            // global lookup
            const intent = await this.shardRouter.executeGlobal(async (db) => {
                const candidate = await db.paymentIntent.findUnique({
                    where: { id: paymentIntentId },
                    select: {
                        id: true,
                        status: true,
                        expiresAt: true,
                        environment: true,
                        merchantId: true,
                        merchant: { select: { userId: true } },
                    },
                });
                if (!candidate)
                    return null;
                return {
                    id: candidate.id,
                    status: candidate.status,
                    expiresAt: candidate.expiresAt,
                    environment: candidate.environment,
                    merchantId: candidate.merchantId,
                    merchantUserId: candidate.merchant.userId,
                };
            });
            mark("globalLookup");
            if (!intent)
                throw new Error("Payment intent not found");
            const intentEnv = intent.environment === "LIVE" ? "live" : "test";
            if (intentEnv !== pathEnvironment) {
                throw new Error(`Environment mismatch: intent is ${intent.environment}, request is ${pathEnvironment.toUpperCase()}`);
            }
            if (intent.expiresAt < new Date()) {
                await this.shardRouter.executeScoped(intent.merchantUserId, async (db) => {
                    await db.paymentIntent.update({
                        where: { id: paymentIntentId },
                        data: {
                            status: prisma_1.PaymentIntentStatus.EXPIRED,
                            expiresAt: new Date(),
                        },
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
            if (intent.status !== prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION)
                throw new Error(`Payment intent already ${intent.status.toLowerCase()}`);
            mark("expiryCheck");
            // update using merchantUserId as shard key
            const updated = await this.shardRouter.executeScoped(intent.merchantUserId, async (db) => {
                const result = db.paymentIntent.update({
                    where: {
                        id: paymentIntentId,
                        status: prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION, //ß
                    },
                    data: {
                        status: prisma_1.PaymentIntentStatus.PROCESSING,
                        confirmedAt: new Date(),
                        processingStartedAt: new Date(),
                    },
                    select: {
                        id: true,
                        status: true,
                        confirmedAt: true,
                        environment: true,
                    }, // avoid FK errors
                });
                logger_1.AuditLogger.audit("payment.intent.confirmed", {
                    actor: "system",
                    actorType: "SYSTEM",
                    paymentIntentId,
                    merchantId: intent.merchantId,
                    oldStatus: intent.status,
                    environment: intent.environment,
                });
                return result;
            });
            mark("updateScoped");
            logger_1.Logger.info("confirmPaymentIntent perf", {
                paymentIntentId,
                totalMs: Math.round(marks["updateScoped"] * 100) / 100,
                deltasMs: {
                    flagCheck: Math.round(marks["flagCheck"] * 100) / 100,
                    lockAcquire: Math.round((marks["lockAcquire"] - marks["flagCheck"]) * 100) / 100,
                    globalLookup: Math.round((marks["globalLookup"] - marks["lockAcquire"]) * 100) /
                        100,
                    expiryCheck: Math.round((marks["expiryCheck"] - marks["globalLookup"]) * 100) /
                        100,
                    updateScoped: Math.round((marks["updateScoped"] - marks["expiryCheck"]) * 100) /
                        100,
                },
            });
            return updated;
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    async cancelPaymentIntent(paymentIntentId, pathEnvironment) {
        const lockKey = `intent:cancel:${paymentIntentId}`;
        const lock = await this.redis.acquireLock(lockKey, 30);
        if (!lock)
            throw new Error("Cancellation in progress");
        try {
            // global lookup
            const intent = await this.shardRouter.executeGlobal(async (db) => {
                const found = await db.paymentIntent.findUnique({
                    where: { id: paymentIntentId },
                    include: { merchant: true },
                });
                if (!found)
                    return null;
                return {
                    id: found.id,
                    status: found.status,
                    environment: found.environment,
                    merchantId: found.merchantId,
                    merchantUserId: found.merchant.userId,
                };
            });
            if (!intent)
                throw new Error("Payment intent not found");
            // environment validation
            const intentEnv = intent.environment === "LIVE" ? "live" : "test";
            if (intentEnv !== pathEnvironment)
                throw new Error("Environment mismatch");
            // status check
            if (!["REQUIRES_CONFIRMATION", "PROCESSING"].includes(intent.status)) {
                throw new Error(`Cannot cancel payment intent in status ${intent.status}`);
            }
            // scoped cancellation update
            await this.shardRouter.executeScoped(intent.merchantUserId, async (db) => {
                await db.paymentIntent.update({
                    where: { id: paymentIntentId },
                    data: {
                        status: prisma_1.PaymentIntentStatus.CANCELLED,
                        cancelledAt: new Date(),
                    },
                });
            });
            logger_1.AuditLogger.audit("payment.intent.cancelled", {
                actor: "customer", // Or get from request context
                actorType: "CUSTOMER",
                paymentIntentId,
                merchantId: intent.merchantId,
                status: intent.status,
            });
            // webhook
            // await WebhookService.sendWebhook(
            //   {
            //     event: WebhookService.EVENTS.PAYMENT_CANCELLED,
            //     merchantId: intent.merchantId,
            //     data: { id: paymentIntentId },
            //   },
            //   intent.environment,
            // );
            // PUBLISH EVENT INSTEAD OF DIRECT WEBHOOK CALL
            const shouldPublishEvents = await system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
            if (shouldPublishEvents) {
                try {
                    await this.kafka.publishPaymentCancelled(paymentIntentId, intent.merchantId, {
                        environment: intent.environment,
                    });
                    logger_1.Logger.info("Payment intent cancelled event published", {
                        paymentIntentId: paymentIntentId,
                    });
                }
                catch (kafkaError) {
                    logger_1.Logger.error("Failed to publish cancel payment intent event", {
                        error: kafkaError.message,
                        paymentIntentId: paymentIntentId,
                    });
                }
            }
            else {
                logger_1.Logger.info("Event publishing disabled - skipping", {
                    paymentIntentId: paymentIntentId,
                });
            }
            return { status: prisma_1.PaymentIntentStatus.CANCELLED };
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    // ================= PROCESS PAYMENT =================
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
            const paymentIntent = await this.shardRouter.executeGlobal(async (db) => {
                const found = await db.paymentIntent.findUnique({
                    where: { id: paymentIntentId },
                    include: { paymentActor: true, merchant: true, riskScore: true },
                });
                if (!found)
                    return null;
                return {
                    ...found,
                    merchantUserId: found.merchant.userId,
                };
            });
            mark("globalLookup");
            if (!paymentIntent)
                throw new Error("Payment intent not found");
            if (!paymentIntent.paymentActorId)
                throw new Error("Payment actor not found");
            const merchantUserId = paymentIntent.merchantUserId;
            const intentEnv = paymentIntent.environment === "LIVE" ? "live" : "test";
            if (intentEnv !== pathEnvironment) {
                throw new Error(`Environment mismatch: intent is ${paymentIntent.environment}, request is ${pathEnvironment.toUpperCase()}`);
            }
            const country = await this.getCachedCountryFromIP(ipAddress);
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
                    country,
                    deviceFingerprint,
                }, merchantUserId);
                logger_1.Logger.info("Phase 2 risk scoring completed", {
                    paymentIntentId,
                    riskScore: finalRisk.score,
                    riskLevel: finalRisk.level,
                    previousScore: paymentIntent.riskScore?.score,
                    previousLevel: paymentIntent.riskScore?.level,
                    isUpdate: !!paymentIntent.riskScore?.id,
                });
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
            const merchantId = paymentIntent.merchantId;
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
            }
            else if (environment === "TEST") {
                gateway = await PaymentService.simulatePaymentGateway(amount, paymentMethod, undefined, riskScore);
            }
            else {
                // REAL rails for LIVE environment
                // This would be where you call your actual payment processor
                gateway = {
                    success: true, // Placeholder
                };
            }
            mark("gatewayCall");
            if (!gateway)
                throw new Error("Payment gateway was not executed");
            const transactionId = crypto_1.default.randomUUID();
            const status = gateway?.success ? "SUCCEEDED" : "FAILED";
            const now = new Date();
            const result = await this.shardRouter.executeScoped(merchantUserId, async (db) => db.$transaction(async (tx) => {
                const intent = await tx.paymentIntent.findUnique({
                    where: { id: paymentIntentId },
                    select: {
                        id: true,
                        status: true,
                        merchantId: true,
                        riskScore: true,
                    },
                });
                if (!intent)
                    throw new Error("Payment intent not found");
                if (intent.status === prisma_1.PaymentIntentStatus.SUCCEEDED ||
                    intent.status === prisma_1.PaymentIntentStatus.FAILED) {
                    throw new Error(`Payment already ${intent.status.toLowerCase()}`);
                }
                if (intent.status !== prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION &&
                    intent.status !== prisma_1.PaymentIntentStatus.PROCESSING) {
                    throw new Error(`Invalid state: ${intent.status}`);
                }
                if (finalRisk.level === prisma_1.RiskLevel.BLOCKED) {
                    await tx.paymentIntent.update({
                        where: { id: paymentIntentId },
                        data: { status: prisma_1.PaymentIntentStatus.FAILED },
                    });
                    logger_1.SecurityLogger.suspiciousActivity("Payment blocked by Phase 2 risk scoring", {
                        paymentIntentId,
                        riskScore: finalRisk.score,
                        riskLevel: finalRisk.level,
                        recommendation: finalRisk.recommendation,
                        customerIp: ipAddress,
                    });
                    throw new Error("Payment blocked due to high risk");
                }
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
                        status,
                        paymentMethod,
                        cardLast4: paymentMethod === prisma_1.PaymentMethod.CARD ? cardLast4 : null,
                        cardBrand: paymentMethod === prisma_1.PaymentMethod.CARD ? cardBrand : null,
                        cardToken: paymentMethod === prisma_1.PaymentMethod.CARD ? cardToken : null,
                        senderBankName: paymentMethod === prisma_1.PaymentMethod.BANK_TRANSFER
                            ? senderBankName
                            : null,
                        senderAccountMasked: paymentMethod === prisma_1.PaymentMethod.BANK_TRANSFER
                            ? senderAccountLast4
                            : null,
                        failureReason: gateway.success ? null : gateway.failureReason,
                        failureCode: gateway.success ? null : gateway.failureCode,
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
                        createdAt: now,
                        processedAt: now,
                    },
                });
                await tx.paymentIntent.update({
                    where: { id: paymentIntentId },
                    data: {
                        status,
                        paymentMethod,
                        capturedAt: gateway.success ? now : null,
                    },
                });
                if (gateway.success) {
                    const balanceField = this.getBalanceField(environment);
                    const currentMerchant = await tx.merchant.findUnique({
                        where: { id: merchantId },
                        select: { [balanceField]: true },
                    });
                    if (!currentMerchant)
                        throw new Error("Merchant not found");
                    const balanceBefore = Number(currentMerchant[balanceField]);
                    const balanceAfter = balanceBefore + netAmount;
                    await tx.merchant.update({
                        where: { id: merchantId },
                        data: {
                            [balanceField]: balanceAfter,
                            updatedAt: now,
                        },
                    });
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
                }
                return {
                    transactionId,
                    status: status,
                    environment,
                    amount,
                    fee,
                    netAmount,
                };
            }, {
                maxWait: 10000,
                timeout: 15000,
            }));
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
            // // PUBLISH EVENTS INSTEAD OF DIRECT WEBHOOK CALLS
            // const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
            // if (shouldPublishEvents) {
            //   try {
            //     if (gateway.success && this.kafka) {
            //       this.kafka.publishPaymentSucceeded(
            //         result.transactionId,
            //         paymentIntentId,
            //         merchantId,
            //         {
            //           amount,
            //           currency,
            //           paymentMethod,
            //           merchantCustomerRef: paymentIntent.merchantCustomerRef,
            //           environment,
            //           processedAt: now,
            //         },
            //       );
            //       Logger.info("Payment succeeded event published", {
            //         transactionId: result.transactionId,
            //       });
            //     } else {
            //       await this.kafka.publishPaymentFailed(
            //         paymentIntentId,
            //         merchantId,
            //         gateway.failureReason || "Payment failed",
            //         {
            //           transactionId: result.transactionId,
            //           amount,
            //           currency,
            //           failureCode: gateway.failureCode,
            //           environment,
            //         },
            //       );
            //       Logger.info("Payment failed event published", {
            //         paymentIntentId,
            //         transactionId: result.transactionId,
            //       });
            //     }
            //   } catch (kafkaError: any) {
            //     Logger.error("Failed to publish payment event", {
            //       error: kafkaError.message,
            //       transactionId: result.transactionId,
            //     });
            //   }
            // } else {
            //   Logger.info("Event publishing disabled - skipping", {
            //     transactionId: result.transactionId,
            //   });
            // }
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
                    globalLookup: Math.round((marks["globalLookup"] - marks["lockAcquire"]) * 100) /
                        100,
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
    async recoverPaymentIntent(paymentIntentId, pathEnvironment) {
        const intent = await this.shardRouter.executeGlobal((db) => db.paymentIntent.findUnique({
            where: { id: paymentIntentId },
            include: { merchant: true, transaction: true },
        }));
        if (!intent)
            throw new Error("Payment intent not found");
        if (intent.transaction)
            return { status: intent.status }; // already resolved
        const intentEnv = intent.environment === "LIVE" ? "live" : "test";
        if (intentEnv !== pathEnvironment)
            throw new Error("Environment mismatch");
        if (intent.status !== prisma_1.PaymentIntentStatus.PROCESSING) {
            return { status: intent.status };
        }
        const expired = intent.processingStartedAt &&
            Date.now() - intent.processingStartedAt.getTime() > 2 * 60 * 1000;
        if (!expired) {
            return { status: prisma_1.PaymentIntentStatus.PROCESSING };
        }
        await this.shardRouter.executeScoped(intent.merchant.userId, async (db) => {
            await db.paymentIntent.update({
                where: { id: paymentIntentId },
                data: {
                    status: prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION,
                    processingStartedAt: null,
                },
            });
        });
        return { status: prisma_1.PaymentIntentStatus.REQUIRES_CONFIRMATION };
    }
    async getPublicPaymentIntent(id, pathEnvironment) {
        const intent = await this.shardRouter.executeGlobal(async (db) => {
            return db.paymentIntent.findFirst({
                where: { id },
                select: {
                    id: true,
                    amount: true,
                    currency: true,
                    status: true,
                    description: true,
                    expiresAt: true,
                    environment: true,
                    merchant: { select: { businessName: true } },
                    riskScore: true,
                },
            });
        });
        if (!intent)
            return null;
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
            merchant: intent.merchant,
            riskAnalysis: {
                score: intent.riskScore?.score,
                level: intent.riskScore?.level,
            },
        };
    }
    // ==================== HELPERS ====================
    static async simulatePaymentGateway(amount, method, options, riskScore) {
        await new Promise((r) => setTimeout(r, 500 + Math.random() * 700));
        if (options?.forceOutcome === "success") {
            return { success: true };
        }
        if (options?.forceOutcome === "fail") {
            return {
                success: false,
                failureCode: options.forceFailureCode ?? payment_types_1.PaymentFailureCode.GATEWAY_ERROR,
                failureReason: "Simulated failure",
            };
        }
        let failureRate = 0.05;
        if (riskScore) {
            if (riskScore > 80)
                failureRate = 0.3;
            else if (riskScore > 60)
                failureRate = 0.15;
            else if (riskScore > 40)
                failureRate = 0.1;
        }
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
                failureReason: "Simulated gateway failure",
            };
        }
        return { success: true };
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
