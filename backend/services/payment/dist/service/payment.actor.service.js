"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentActorService = void 0;
// backend/services/payment/src/service/payment.actor.service.ts
const crypto_1 = __importDefault(require("crypto"));
const logger_1 = require("@shared/logger/logger");
const risk_service_1 = require("../risk/risk.service");
const cache_service_1 = require("@shared/database/cache-service");
class PaymentActorService {
    constructor(shardRouter, redis) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
    }
    /**
     * Find or create a PaymentActor with caching
     */
    async findOrCreatePaymentActor(identifiers, shardKey) {
        const { deviceFingerprint, ipAddress, bankAccountNumber, senderName, country, userAgent, } = identifiers;
        // hash sensitive data
        const bankAccountHash = bankAccountNumber
            ? this.hashIdentifier(bankAccountNumber)
            : undefined;
        const senderNameHash = senderName
            ? this.hashIdentifier(senderName.toLowerCase().trim())
            : undefined;
        const key = shardKey ||
            bankAccountHash ||
            deviceFingerprint ||
            ipAddress ||
            crypto_1.default.randomUUID();
        // try cache first
        if (this.cacheService) {
            const cached = await this.cacheService.getActor({
                bankAccountHash,
                deviceFingerprint,
                ipAddress,
            }, key);
            if (cached) {
                // update last seen asynchronously (fire and forget)
                this.updateActorLastSeen(key, cached.id).catch((err) => {
                    logger_1.Logger.warn("Failed to update actor last seen", {
                        actorId: cached.id,
                        error: err.message,
                    });
                });
                return { id: cached.id, isNew: false };
            }
        }
        // cache miss - query database
        const existingActor = await this.shardRouter.executeScoped(key, async (db) => {
            // bank account has highest priority
            if (bankAccountHash) {
                const actor = await db.paymentActor.findFirst({
                    where: { bankAccountHash },
                });
                if (actor)
                    return actor;
            }
            // device + IP
            if (deviceFingerprint && ipAddress) {
                const actor = await db.paymentActor.findFirst({
                    where: {
                        deviceFingerprint,
                        ipAddress,
                    },
                });
                if (actor)
                    return actor;
            }
            // device only
            if (deviceFingerprint) {
                const actor = await db.paymentActor.findFirst({
                    where: {
                        deviceFingerprint,
                    },
                    orderBy: {
                        lastSeenAt: "desc",
                    },
                });
                if (actor)
                    return actor;
            }
            return null;
        });
        if (existingActor) {
            // Update cache with found actor
            if (this.cacheService) {
                await this.cacheService.cacheActor(existingActor, {
                    bankAccountHash,
                    deviceFingerprint,
                    ipAddress,
                });
            }
            // update last seen asynchronously
            this.updateActorLastSeen(key, existingActor.id).catch((err) => {
                logger_1.Logger.warn("Failed to update actor last seen", {
                    actorId: existingActor.id,
                    error: err.message,
                });
            });
            // update other identifiers asynchronously
            this.updateActorIdentifiers(key, existingActor.id, {
                deviceFingerprint,
                ipAddress,
                country,
                userAgent,
                bankAccountHash,
                senderNameHash,
            }).catch((err) => {
                logger_1.Logger.warn("Failed to update actor identifiers", {
                    actorId: existingActor.id,
                    error: err.message,
                });
            });
            logger_1.Logger.info("Found existing payment actor", {
                actorId: existingActor.id,
                riskScore: existingActor.riskScore,
            });
            return { id: existingActor.id, isNew: false };
        }
        // create new actor
        const newActor = await this.shardRouter.executeScoped(key, async (db) => {
            return db.paymentActor.create({
                data: {
                    deviceFingerprint,
                    ipAddress,
                    bankAccountHash,
                    senderNameHash,
                    country,
                    userAgent,
                    firstSeenAt: new Date(),
                    lastSeenAt: new Date(),
                },
            });
        });
        // cache the new actor
        if (this.cacheService) {
            await this.cacheService.cacheActor(newActor, {
                bankAccountHash,
                deviceFingerprint,
                ipAddress,
            });
        }
        logger_1.Logger.info("Created new payment actor", {
            actorId: newActor.id,
            hasBankAccount: !!bankAccountHash,
            hasDevice: !!deviceFingerprint,
        });
        return { id: newActor.id, isNew: true };
    }
    /**
     * Update actor last seen asynchronously (fire and forget)
     */
    async updateActorLastSeen(shardingKey, actorId) {
        await this.shardRouter.executeScoped(shardingKey, async (db) => {
            await db.paymentActor.update({
                where: { id: actorId },
                data: { lastSeenAt: new Date() },
            });
        });
    }
    /**
     * Update actor identifiers asynchronously
     */
    async updateActorIdentifiers(shardingKey, actorId, updates) {
        const updateData = {};
        if (updates.deviceFingerprint)
            updateData.deviceFingerprint = updates.deviceFingerprint;
        if (updates.ipAddress)
            updateData.ipAddress = updates.ipAddress;
        if (updates.country)
            updateData.country = updates.country;
        if (updates.userAgent)
            updateData.userAgent = updates.userAgent;
        if (updates.bankAccountHash)
            updateData.bankAccountHash = updates.bankAccountHash;
        if (updates.senderNameHash)
            updateData.senderNameHash = updates.senderNameHash;
        if (Object.keys(updateData).length === 0)
            return;
        await this.shardRouter.executeScoped(shardingKey, async (db) => {
            await db.paymentActor.update({
                where: { id: actorId },
                data: updateData,
            });
        });
    }
    /**
     * Update actor's risk metrics after a transaction
     * Now supports additional metadata updates
     */
    async updateActorMetrics(merchantUserId, actorId, amount, riskScore, success, additionalMetrics) {
        await this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const actor = await db.paymentActor.findUnique({
                where: { id: actorId },
            });
            if (!actor) {
                logger_1.Logger.warn("Payment actor not found for metrics update", { actorId });
                return;
            }
            const newTotalPaid = success
                ? actor.totalPaid.toNumber() + amount
                : actor.totalPaid.toNumber();
            const newCount = success
                ? actor.transactionCount + 1
                : actor.transactionCount;
            // simple running average for risk score
            const newRiskScore = actor.transactionCount === 0
                ? riskScore
                : Math.round((actor.riskScore * actor.transactionCount + riskScore) /
                    (actor.transactionCount + 1));
            // determine risk level
            let riskLevel;
            if (newRiskScore < risk_service_1.RiskScoringService.THRESHOLDS.LOW)
                riskLevel = "LOW";
            else if (newRiskScore < risk_service_1.RiskScoringService.THRESHOLDS.MEDIUM)
                riskLevel = "MEDIUM";
            else if (newRiskScore < risk_service_1.RiskScoringService.THRESHOLDS.HIGH)
                riskLevel = "HIGH";
            else
                riskLevel = "BLOCKED";
            // Build update data with metrics
            const updateData = {
                totalPaid: newTotalPaid,
                transactionCount: newCount,
                riskScore: newRiskScore,
                riskLevel,
                lastSeenAt: new Date(),
            };
            // Add additional metrics if provided
            if (additionalMetrics) {
                if (additionalMetrics.lastEnrichedAt) {
                }
                const allowedFields = [
                    "deviceFingerprint",
                    "ipAddress",
                    "country",
                    "userAgent",
                    "bankAccountHash",
                    "senderNameHash",
                ];
                for (const [key, value] of Object.entries(additionalMetrics)) {
                    if (allowedFields.includes(key) &&
                        value !== undefined &&
                        value !== null) {
                        updateData[key] = value;
                    }
                }
            }
            await db.paymentActor.update({
                where: { id: actorId },
                data: updateData,
            });
            // Invalidate cache
            if (this.cacheService) {
                await this.cacheService.invalidateActorCache(actorId);
            }
            logger_1.Logger.info("Updated payment actor metrics", {
                actorId,
                newRiskScore,
                riskLevel,
                transactionCount: newCount,
            });
        });
    }
    /**
     * Update actor with enrichment data (IP reputation, geolocation, etc.)
     */
    async enrichActor(merchantUserId, actorId, enrichmentData) {
        await this.shardRouter.executeScoped(merchantUserId, async (db) => {
            const actor = await db.paymentActor.findUnique({
                where: { id: actorId },
            });
            if (!actor) {
                logger_1.Logger.warn("Payment actor not found for enrichment", { actorId });
                return;
            }
            const updateData = {
                lastSeenAt: new Date(),
            };
            if (enrichmentData.ipAddress)
                updateData.ipAddress = enrichmentData.ipAddress;
            if (enrichmentData.country)
                updateData.country = enrichmentData.country;
            if (enrichmentData.deviceFingerprint)
                updateData.deviceFingerprint = enrichmentData.deviceFingerprint;
            if (enrichmentData.userAgent)
                updateData.userAgent = enrichmentData.userAgent;
            if (enrichmentData.riskScore !== undefined &&
                enrichmentData.riskScore !== actor.riskScore) {
                updateData.riskScore = enrichmentData.riskScore;
                if (enrichmentData.riskLevel) {
                    updateData.riskLevel = enrichmentData.riskLevel;
                }
            }
            await db.paymentActor.update({
                where: { id: actorId },
                data: updateData,
            });
            // Invalidate cache
            if (this.cacheService) {
                await this.cacheService.invalidateActorCache(actorId);
            }
            logger_1.Logger.info("Enriched payment actor", {
                actorId,
                updates: Object.keys(updateData).filter((k) => k !== "lastSeenAt"),
            });
        });
    }
    /**
     * Update actor's device association confidence
     */
    // async updateDeviceConfidence(
    //   merchantUserId: string,
    //   actorId: string,
    //   deviceFingerprint: string,
    //   confidence: number,
    // ): Promise<void> {
    //   await this.shardRouter.executeScoped(merchantUserId, async (db) => {
    //     const device = await db.actorDevice.findUnique({
    //       where: { fingerprint: deviceFingerprint },
    //     });
    //     if (!device) {
    //       Logger.warn("Device not found for confidence update", {
    //         actorId,
    //         deviceFingerprint,
    //       });
    //       return;
    //     }
    //     await db.paymentActorDevice.updateMany({
    //       where: {
    //         paymentActorId: actorId,
    //         actorDeviceId: device.id,
    //       },
    //       data: {
    //         confidence: Math.min(confidence, 1.0),
    //         updatedAt: new Date(),
    //       },
    //     });
    //     Logger.info("Updated device confidence", {
    //       actorId,
    //       deviceFingerprint,
    //       confidence,
    //     });
    //   });
    // }
    /** block a payment actor */
    async blockActor(actorId, reason) {
        await this.shardRouter.executeScoped(actorId, async (db) => {
            await db.paymentActor.update({
                where: { id: actorId },
                data: {
                    isBlocked: true,
                    blockReason: reason,
                    riskLevel: "BLOCKED",
                },
            });
        });
        if (this.cacheService) {
            await this.cacheService.invalidateActorCache(actorId);
        }
        logger_1.Logger.warn("Blocked payment actor", { actorId, reason });
    }
    /** unblock a payment actor */
    async unblockActor(actorId, reason) {
        await this.shardRouter.executeScoped(actorId, async (db) => {
            await db.paymentActor.update({
                where: { id: actorId },
                data: {
                    isBlocked: false,
                    blockReason: reason || null,
                    riskLevel: "MEDIUM",
                },
            });
        });
        if (this.cacheService) {
            await this.cacheService.invalidateActorCache(actorId);
        }
        logger_1.Logger.info("Unblocked payment actor", { actorId, reason });
    }
    /** get actor's payment history for risk analysis */
    async getActorHistory(actorId) {
        return this.shardRouter.executeScoped(actorId, async (db) => {
            const actor = await db.paymentActor.findUnique({
                where: { id: actorId },
                include: {
                    paymentIntents: {
                        orderBy: { createdAt: "desc" },
                        take: 10,
                    },
                },
            });
            return actor;
        });
    }
    /** get actor's risk summary */
    async getActorRiskSummary(actorId) {
        return this.shardRouter.executeScoped(actorId, async (db) => {
            const actor = await db.paymentActor.findUnique({
                where: { id: actorId },
                select: {
                    id: true,
                    riskScore: true,
                    riskLevel: true,
                    transactionCount: true,
                    totalPaid: true,
                    isBlocked: true,
                    blockReason: true,
                    firstSeenAt: true,
                    lastSeenAt: true,
                },
            });
            return actor;
        });
    }
    /** hash identifier (bank account, name) consistently */
    hashIdentifier(value) {
        return crypto_1.default.createHash("sha256").update(value).digest("hex");
    }
}
exports.PaymentActorService = PaymentActorService;
