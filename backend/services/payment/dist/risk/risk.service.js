"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RiskScoringService = void 0;
exports.buildRiskExplanation = buildRiskExplanation;
// backend/services/payment/src/risk/risk.service.ts
/** AI RISK SCORING SERVICE (HEURISTIC V0) */
const prisma_1 = require("@shared/generated/prisma");
const risk_helper_1 = require("./risk.helper");
const ipreputation_1 = require("./ipreputation");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const logger_1 = require("@shared/logger/logger");
function toRiskSignalJSON(signal) {
    return {
        factor: signal.factor,
        score: signal.score,
        weight: signal.weight,
        severity: signal.severity,
        explanation: signal.description,
    };
}
// ==================== RISK SCORING SERVICE ====================
class RiskScoringService extends risk_helper_1.RiskHelper {
    static initialize(shardRouter, redis) {
        this.shardRouter = shardRouter;
        if (redis) {
            this.redis = redis;
            system_flag_guard_1.SystemFlagGuard.initialize();
        }
    }
    // ==================== MAIN SCORING FUNCTION ====================
    static async calculateRiskScore(input, shardingKey) {
        // CHECK IF RISK ENGINE IS ENABLED
        if (this.redis) {
            try {
                await system_flag_guard_1.SystemFlagGuard.ensureRiskEngineEnabled();
            }
            catch (error) {
                logger_1.Logger.warn("Risk engine disabled - returning default risk assessment", {
                    paymentIntentId: input.paymentIntentId,
                    context: input.context,
                });
                // return default medium-risk assessment when engine is disabled
                const defaultResult = {
                    score: 50,
                    level: "MEDIUM",
                    recommendation: "REVIEW",
                    signals: [
                        {
                            factor: "risk_engine_disabled",
                            weight: 1.0,
                            score: 50,
                            description: "Risk engine is temporarily disabled",
                            severity: "medium",
                        },
                    ],
                    summary: {
                        total_signals: 1,
                        critical_signals: 0,
                        high_signals: 0,
                    },
                    rulesTriggered: ["RISK_ENGINE_DISABLED"],
                };
                return defaultResult;
            }
        }
        if (!this.shardRouter) {
            throw new Error("RiskScoringService not initialized with ShardRouter");
        }
        const signals = [];
        // calculate all component scores with explanations
        const [amountSignals, velocitySignals, deviceSignals, ipSignals, locationSignals, actorSignals,] = await Promise.all([
            this.scoreAmountWithExplanation(input.amount, input.currency, input.paymentActorId, shardingKey),
            this.scoreVelocityWithExplanation(input.paymentActorId, shardingKey),
            this.scoreDeviceWithExplanation(input.paymentActorId, input.deviceFingerprint, shardingKey),
            this.scoreIPWithExplanation(input.ipAddress, shardingKey),
            this.scoreLocationWithExplanation(input.country, input.merchantCountry),
            this.scoreActorHistoryWithExplanation(input.paymentActorId, shardingKey),
        ]);
        signals.push(...amountSignals, ...velocitySignals, ...deviceSignals, ...ipSignals, ...locationSignals, ...actorSignals);
        // calculate weighted total score
        const score = Math.round(signals.reduce((total, signal) => {
            return total + signal.score * signal.weight;
        }, 0));
        // determine risk level
        let level;
        if (score < this.THRESHOLDS.LOW)
            level = "LOW";
        else if (score < this.THRESHOLDS.MEDIUM)
            level = "MEDIUM";
        else if (score < this.THRESHOLDS.HIGH)
            level = "HIGH";
        else
            level = "BLOCKED";
        // determine recommendation
        let recommendation;
        // if (level === "BLOCKED" || score > 90) recommendation = "DECLINE";
        // else if (level === "HIGH" || score > 70) recommendation = "REVIEW";
        // else recommendation = "APPROVE";
        if (input.context === "INTENT") {
            if (level === "BLOCKED" || score > 90)
                recommendation = "DECLINE";
            else if (level === "HIGH" || score > 70)
                recommendation = "REVIEW";
            else
                recommendation = "APPROVE";
        }
        else {
            if (level === "BLOCKED" || score > 90)
                recommendation = "DECLINE"; // “high risk detected”
            else if (level === "HIGH")
                recommendation = "REVIEW"; // “flag for monitoring”
            else
                recommendation = "APPROVE"; // “clean transaction”
        }
        // summarize signals
        const summary = {
            total_signals: signals.length,
            critical_signals: signals.filter((s) => s.severity === "critical").length,
            high_signals: signals.filter((s) => s.severity === "high").length,
        };
        // sort signals by severity and score
        const sortedSignals = signals.sort((a, b) => {
            const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
            if (severityOrder[a.severity] !== severityOrder[b.severity]) {
                return severityOrder[a.severity] - severityOrder[b.severity];
            }
            return b.score - a.score;
        });
        // store risk score with signals in database
        const rulesTriggered = sortedSignals
            .filter((s) => s.severity === "high" || s.severity === "critical")
            .map((s) => s.factor.toUpperCase());
        const jsonSignals = sortedSignals.map(toRiskSignalJSON);
        await this.shardRouter.executeScoped(shardingKey, async (db) => {
            const existing = await db.riskScore.findUnique({
                where: { paymentIntentId: input.paymentIntentId },
            });
            if (existing) {
                await db.riskScoreHistory.create({
                    data: {
                        riskScoreId: existing.id,
                        paymentIntentId: existing.paymentIntentId,
                        paymentActorId: existing.paymentActorId,
                        phase: existing.phase,
                        context: existing.context ?? prisma_1.Prisma.DbNull,
                        score: existing.score,
                        level: existing.level,
                        amountScore: existing.amountScore,
                        velocityScore: existing.velocityScore,
                        deviceScore: existing.deviceScore,
                        ipScore: existing.ipScore,
                        locationScore: existing.locationScore,
                        actorHistoryScore: existing.actorHistoryScore,
                        rulesTriggered: existing.rulesTriggered,
                        signals: existing.signals ?? [],
                        ipAddress: existing.ipAddress,
                        country: existing.country,
                        deviceFingerprint: existing.deviceFingerprint,
                        createdAt: existing.createdAt,
                    },
                });
            }
            return db.riskScore.upsert({
                where: { paymentIntentId: input.paymentIntentId },
                update: {
                    phase: input.context,
                    context: {
                        source: "heuristic_v0",
                        reason: input.context === "INTENT"
                            ? "pre_authorization"
                            : "post_settlement",
                    },
                    score,
                    level,
                    amountScore: Math.round(amountSignals.reduce((sum, s) => sum + s.score, 0)),
                    velocityScore: Math.round(velocitySignals.reduce((sum, s) => sum + s.score, 0)),
                    deviceScore: Math.round(deviceSignals.reduce((sum, s) => sum + s.score, 0)),
                    ipScore: Math.round(ipSignals.reduce((sum, s) => sum + s.score, 0)),
                    locationScore: Math.round(locationSignals.reduce((sum, s) => sum + s.score, 0)),
                    actorHistoryScore: Math.round(actorSignals.reduce((sum, s) => sum + s.score, 0)),
                    rulesTriggered,
                    signals: sortedSignals.map(toRiskSignalJSON),
                    ipAddress: input.ipAddress,
                    country: input.country,
                    deviceFingerprint: input.deviceFingerprint,
                },
                create: {
                    paymentIntentId: input.paymentIntentId,
                    paymentActorId: input.paymentActorId,
                    phase: input.context,
                    context: {
                        source: "heuristic_v0",
                        reason: input.context === "INTENT"
                            ? "pre_authorization"
                            : "post_settlement",
                    },
                    score,
                    level,
                    amountScore: Math.round(amountSignals.reduce((sum, s) => sum + s.score, 0)),
                    velocityScore: Math.round(velocitySignals.reduce((sum, s) => sum + s.score, 0)),
                    deviceScore: Math.round(deviceSignals.reduce((sum, s) => sum + s.score, 0)),
                    ipScore: Math.round(ipSignals.reduce((sum, s) => sum + s.score, 0)),
                    locationScore: Math.round(locationSignals.reduce((sum, s) => sum + s.score, 0)),
                    actorHistoryScore: Math.round(actorSignals.reduce((sum, s) => sum + s.score, 0)),
                    rulesTriggered,
                    signals: sortedSignals.map(toRiskSignalJSON),
                    ipAddress: input.ipAddress,
                    country: input.country,
                    deviceFingerprint: input.deviceFingerprint,
                },
            });
        });
        return {
            score,
            level,
            recommendation,
            signals: sortedSignals,
            summary,
            rulesTriggered,
        };
    }
    // ==================== AMOUNT RISK WITH EXPLANATION ====================
    static async scoreAmountWithExplanation(amount, currency, paymentActorId, shardingKey) {
        const signals = [];
        const rate = await this.getRate(currency);
        const normalizedAmount = amount / rate;
        // Base amount risk
        if (normalizedAmount >= 10000) {
            signals.push({
                factor: "large_amount",
                weight: this.WEIGHTS.AMOUNT,
                score: 90,
                description: `Transaction amount €${normalizedAmount.toFixed(2)} is very large`,
                severity: "critical",
            });
        }
        else if (normalizedAmount >= 2000) {
            signals.push({
                factor: "elevated_amount",
                weight: this.WEIGHTS.AMOUNT,
                score: 75,
                description: `Transaction amount €${normalizedAmount.toFixed(2)} is elevated`,
                severity: "high",
            });
        }
        else if (normalizedAmount >= 500) {
            signals.push({
                factor: "moderate_amount",
                weight: this.WEIGHTS.AMOUNT,
                score: 50,
                description: `Transaction amount €${normalizedAmount.toFixed(2)} is moderate`,
                severity: "medium",
            });
        }
        else {
            signals.push({
                factor: "normal_amount",
                weight: this.WEIGHTS.AMOUNT,
                score: 10,
                description: `Transaction amount €${normalizedAmount.toFixed(2)} is within normal range`,
                severity: "low",
            });
        }
        // Check for amount spike compared to actor's history
        if (paymentActorId && shardingKey && this.shardRouter) {
            const actor = await this.shardRouter.executeScoped(shardingKey, async (db) => {
                return db.paymentActor.findUnique({
                    where: { id: paymentActorId },
                    include: {
                        paymentIntents: {
                            where: { status: "SUCCEEDED" },
                            take: 10,
                            orderBy: { createdAt: "desc" },
                        },
                    },
                });
            });
            if (actor && actor.paymentIntents.length > 0) {
                const avgPastAmount = actor.paymentIntents.reduce((sum, pi) => sum + Number(pi.amount), 0) /
                    actor.paymentIntents.length;
                const spike = amount / avgPastAmount;
                if (spike > 5) {
                    signals.push({
                        factor: "amount_spike_extreme",
                        weight: this.WEIGHTS.AMOUNT * 0.5,
                        score: 85,
                        description: `Amount is ${spike.toFixed(1)}x higher than user's average (€${avgPastAmount.toFixed(2)})`,
                        severity: "critical",
                    });
                }
                else if (spike > 3) {
                    signals.push({
                        factor: "amount_spike_high",
                        weight: this.WEIGHTS.AMOUNT * 0.3,
                        score: 60,
                        description: `Amount is ${spike.toFixed(1)}x higher than user's average (€${avgPastAmount.toFixed(2)})`,
                        severity: "high",
                    });
                }
            }
        }
        return signals;
    }
    // ==================== VELOCITY RISK WITH EXPLANATION ====================
    static async scoreVelocityWithExplanation(paymentActorId, shardingKey) {
        const signals = [];
        if (!paymentActorId || !shardingKey || !this.shardRouter) {
            signals.push({
                factor: "unknown_actor",
                weight: this.WEIGHTS.VELOCITY,
                score: 40,
                description: "First time user - no payment history",
                severity: "medium",
            });
            return signals;
        }
        const now = new Date();
        const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const [hourCount, dayCount] = await Promise.all([
            this.shardRouter.executeScoped(shardingKey, async (db) => {
                return db.paymentIntent.count({
                    where: { paymentActorId, createdAt: { gte: oneHourAgo } },
                });
            }),
            this.shardRouter.executeScoped(shardingKey, async (db) => {
                return db.paymentIntent.count({
                    where: { paymentActorId, createdAt: { gte: oneDayAgo } },
                });
            }),
        ]);
        if (hourCount >= 5) {
            signals.push({
                factor: "high_velocity_hour",
                weight: this.WEIGHTS.VELOCITY,
                score: 90,
                description: `${hourCount} payment attempts in the last hour`,
                severity: "critical",
            });
        }
        else if (hourCount >= 3) {
            signals.push({
                factor: "elevated_velocity_hour",
                weight: this.WEIGHTS.VELOCITY,
                score: 70,
                description: `${hourCount} payment attempts in the last hour`,
                severity: "high",
            });
        }
        if (dayCount >= 10) {
            signals.push({
                factor: "high_velocity_day",
                weight: this.WEIGHTS.VELOCITY * 0.5,
                score: 60,
                description: `${dayCount} payment attempts in the last 24 hours`,
                severity: "high",
            });
        }
        else if (dayCount >= 5) {
            signals.push({
                factor: "moderate_velocity_day",
                weight: this.WEIGHTS.VELOCITY * 0.3,
                score: 40,
                description: `${dayCount} payment attempts in the last 24 hours`,
                severity: "medium",
            });
        }
        if (signals.length === 0) {
            signals.push({
                factor: "normal_velocity",
                weight: this.WEIGHTS.VELOCITY,
                score: 15,
                description: "Payment frequency is within normal range",
                severity: "low",
            });
        }
        return signals;
    }
    static async scoreDeviceWithExplanation(paymentActorId, fingerprint, shardingKey) {
        const signals = [];
        if (!fingerprint) {
            signals.push({
                factor: "no_device_fingerprint",
                weight: this.WEIGHTS.DEVICE,
                score: 30,
                description: "No device fingerprint provided",
                severity: "medium",
            });
            return signals;
        }
        if (!paymentActorId || !shardingKey || !this.shardRouter) {
            signals.push({
                factor: "unverified_device",
                weight: this.WEIGHTS.DEVICE,
                score: 40,
                description: "Device not verified for this actor",
                severity: "medium",
            });
            return signals;
        }
        const actorDevice = await this.shardRouter.executeScoped(shardingKey, async (db) => {
            return db.paymentActorDevice.findFirst({
                where: {
                    paymentActorId,
                    device: { fingerprint },
                },
                include: {
                    device: true, // fetch the ActorDevice info
                },
            });
        });
        if (!actorDevice) {
            signals.push({
                factor: "new_device_for_actor",
                weight: this.WEIGHTS.DEVICE,
                score: 50,
                description: "Device not seen before for this user",
                severity: "high",
            });
            return signals;
        }
        const deviceAge = Date.now() - actorDevice.device.firstSeenAt.getTime();
        const daysSinceFirstSeen = deviceAge / (1000 * 60 * 60 * 24);
        // base trust/confidence
        const confidenceScore = Math.max(5, 50 * (1 - actorDevice.confidence)); // higher confidence = lower score
        signals.push({
            factor: "known_device_for_actor",
            weight: this.WEIGHTS.DEVICE,
            score: confidenceScore,
            description: `Device seen before for this user with confidence ${actorDevice.confidence}`,
            severity: actorDevice.confidence > 0.8 ? "low" : "medium",
        });
        // consider device age
        if (daysSinceFirstSeen < 1) {
            signals.push({
                factor: "very_new_device",
                weight: this.WEIGHTS.DEVICE,
                score: 50,
                description: "Device first seen less than 24 hours ago",
                severity: "high",
            });
        }
        else if (daysSinceFirstSeen < 7) {
            signals.push({
                factor: "recent_device",
                weight: this.WEIGHTS.DEVICE,
                score: 30,
                description: `Device first seen ${Math.floor(daysSinceFirstSeen)} days ago`,
                severity: "medium",
            });
        }
        else {
            signals.push({
                factor: "established_device",
                weight: this.WEIGHTS.DEVICE,
                score: 10,
                description: `Device first seen ${Math.floor(daysSinceFirstSeen)} days ago`,
                severity: "low",
            });
        }
        // consider device trust flag
        if (actorDevice.device.isTrusted) {
            signals.push({
                factor: "trusted_device",
                weight: this.WEIGHTS.DEVICE,
                score: 5,
                description: "Device is marked trusted for this user",
                severity: "low",
            });
        }
        return signals;
    }
    // ==================== IP RISK WITH EXPLANATION ====================
    static async scoreIPWithExplanation(ipAddress, shardingKey) {
        const signals = [];
        if (!ipAddress) {
            signals.push({
                factor: "no_ip_address",
                weight: this.WEIGHTS.IP,
                score: 35,
                description: "No IP address provided",
                severity: "medium",
            });
            return signals;
        }
        // Non-blocking IP reputation check
        // If we need immediate result for high-risk decisions, wait for it
        // Otherwise, use cached/default and let background processing handle it
        let rep;
        try {
            // Use waitForResult: true only for critical flows where we need accurate IP data
            // For normal flows, this will use cache or return default without blocking
            rep = await ipreputation_1.IPReputationService.checkIP(ipAddress, {
                waitForResult: false, // Don't block on external API calls
                timeoutMs: 500, // Short timeout if we do need to wait
            });
        }
        catch (err) {
            logger_1.Logger.warn("IP reputation check threw unexpectedly", {
                ipAddress,
                error: err.message,
            });
            signals.push({
                factor: "ip_reputation_unavailable",
                weight: this.WEIGHTS.IP,
                score: 30,
                description: "IP reputation check unavailable",
                severity: "medium",
            });
            return signals;
        }
        if (rep.isTor) {
            signals.push({
                factor: "tor_network",
                weight: this.WEIGHTS.IP,
                score: 95,
                description: "Connection through Tor network detected",
                severity: "critical",
            });
        }
        else if (rep.isVPN || rep.isProxy) {
            signals.push({
                factor: "vpn_proxy",
                weight: this.WEIGHTS.IP,
                score: 80,
                description: "VPN or proxy connection detected",
                severity: "critical",
            });
        }
        else if (rep.isDatacenter) {
            signals.push({
                factor: "datacenter_ip",
                weight: this.WEIGHTS.IP,
                score: 60,
                description: "IP belongs to datacenter, not residential",
                severity: "high",
            });
        }
        if (rep.fraudScore > 80) {
            signals.push({
                factor: "high_fraud_score",
                weight: this.WEIGHTS.IP * 0.5,
                score: 75,
                description: `IP has high fraud score: ${rep.fraudScore}/100`,
                severity: "critical",
            });
        }
        else if (rep.abuseConfidence > 50) {
            signals.push({
                factor: "abuse_reports",
                weight: this.WEIGHTS.IP * 0.3,
                score: 60,
                description: `IP has ${rep.abuseConfidence}% abuse confidence`,
                severity: "high",
            });
        }
        // Check historical success from this IP (this is fast, stays synchronous)
        if (shardingKey && this.shardRouter) {
            const successCount = await this.shardRouter.executeScoped(shardingKey, async (db) => {
                return db.transaction.count({
                    where: { ipAddress, status: "SUCCEEDED" },
                });
            });
            if (successCount >= 5) {
                signals.push({
                    factor: "known_good_ip",
                    weight: this.WEIGHTS.IP * 0.3,
                    score: 10,
                    description: `IP has ${successCount} successful payments`,
                    severity: "low",
                });
            }
            else if (successCount >= 1) {
                signals.push({
                    factor: "some_history",
                    weight: this.WEIGHTS.IP * 0.2,
                    score: 25,
                    description: `IP has ${successCount} successful payment(s)`,
                    severity: "low",
                });
            }
        }
        if (signals.length === 0) {
            signals.push({
                factor: "clean_ip",
                weight: this.WEIGHTS.IP,
                score: 30,
                description: "IP address appears clean, no history",
                severity: "low",
            });
        }
        return signals;
    }
    // ==================== LOCATION RISK WITH EXPLANATION ====================
    static async scoreLocationWithExplanation(customerCountry, merchantCountry) {
        const signals = [];
        if (!customerCountry) {
            signals.push({
                factor: "unknown_location",
                weight: this.WEIGHTS.LOCATION,
                score: 30,
                description: "Customer location unknown",
                severity: "medium",
            });
            return signals;
        }
        // Country mismatch
        if (merchantCountry && customerCountry !== merchantCountry) {
            signals.push({
                factor: "country_mismatch",
                weight: this.WEIGHTS.LOCATION,
                score: 30,
                description: `Customer in ${customerCountry}, merchant in ${merchantCountry}`,
                severity: "medium",
            });
        }
        // High-risk countries (adjust based on your data)
        const elevatedRiskCountries = ["RU", "UA", "BY"];
        if (elevatedRiskCountries.includes(customerCountry)) {
            signals.push({
                factor: "elevated_risk_country",
                weight: this.WEIGHTS.LOCATION * 0.5,
                score: 50,
                description: `Transaction from elevated-risk country: ${customerCountry}`,
                severity: "high",
            });
        }
        if (signals.length === 0) {
            signals.push({
                factor: "normal_location",
                weight: this.WEIGHTS.LOCATION,
                score: 10,
                description: `Transaction from ${customerCountry}`,
                severity: "low",
            });
        }
        return signals;
    }
    // ==================== ACTOR HISTORY WITH EXPLANATION ====================
    static async scoreActorHistoryWithExplanation(paymentActorId, shardingKey) {
        const signals = [];
        if (!paymentActorId || !shardingKey || !this.shardRouter) {
            signals.push({
                factor: "no_history",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 40,
                description: "No payment history - first transaction",
                severity: "medium",
            });
            return signals;
        }
        const actor = await this.shardRouter.executeScoped(shardingKey, async (db) => {
            return db.paymentActor.findUnique({
                where: { id: paymentActorId },
                include: {
                    paymentIntents: {
                        include: { transaction: true },
                        orderBy: { createdAt: "desc" },
                        take: 20,
                    },
                },
            });
        });
        if (!actor) {
            signals.push({
                factor: "no_history",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 40,
                description: "No payment history available",
                severity: "medium",
            });
            return signals;
        }
        if (actor.isBlocked) {
            signals.push({
                factor: "blocked_actor",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 100,
                description: `User blocked: ${actor.blockReason || "Policy violation"}`,
                severity: "critical",
            });
            return signals;
        }
        const recentPayments = actor.paymentIntents.filter((pi) => pi.transaction);
        if (recentPayments.length === 0) {
            signals.push({
                factor: "no_completed_payments",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 35,
                description: "User has no completed payments",
                severity: "medium",
            });
            return signals;
        }
        const successCount = recentPayments.filter((pi) => pi.transaction?.status === "SUCCEEDED").length;
        const successRate = successCount / recentPayments.length;
        if (successRate < 0.3) {
            signals.push({
                factor: "low_success_rate",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 85,
                description: `Only ${Math.round(successRate * 100)}% of past payments succeeded`,
                severity: "critical",
            });
        }
        else if (successRate < 0.5) {
            signals.push({
                factor: "moderate_success_rate",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 60,
                description: `${Math.round(successRate * 100)}% of past payments succeeded`,
                severity: "high",
            });
        }
        else if (successRate < 0.7) {
            signals.push({
                factor: "decent_success_rate",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 40,
                description: `${Math.round(successRate * 100)}% of past payments succeeded`,
                severity: "medium",
            });
        }
        // High success rate with established history = trusted
        if (actor.transactionCount >= 10 && successRate > 0.9) {
            signals.push({
                factor: "trusted_actor",
                weight: this.WEIGHTS.ACTOR_HISTORY * 0.5,
                score: 5,
                description: `Trusted user: ${actor.transactionCount} successful payments`,
                severity: "low",
            });
        }
        if (signals.length === 0) {
            signals.push({
                factor: "normal_history",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: Math.min(actor.riskScore, 50),
                description: `User has ${actor.transactionCount} payment(s) on record`,
                severity: "low",
            });
        }
        return signals;
    }
}
exports.RiskScoringService = RiskScoringService;
RiskScoringService.THRESHOLDS = {
    LOW: 30,
    MEDIUM: 60,
    HIGH: 80,
};
RiskScoringService.WEIGHTS = {
    AMOUNT: 0.2,
    VELOCITY: 0.25,
    DEVICE: 0.15,
    IP: 0.15,
    LOCATION: 0.1,
    ACTOR_HISTORY: 0.15,
};
// ==================== RISK RESULT BUILDER ====================
function buildRiskExplanation(riskScore) {
    // This function reconstructs the explainable format from stored data
    // Use this when retrieving historical risk scores
    const signals = [];
    // Reconstruct signals from stored data (simplified version)
    if (riskScore.amountScore > 0) {
        signals.push({
            factor: "amount_risk",
            weight: 0.2,
            score: riskScore.amountScore,
            description: `Transaction amount contributed ${riskScore.amountScore} points`,
            severity: riskScore.amountScore > 70
                ? "high"
                : riskScore.amountScore > 40
                    ? "medium"
                    : "low",
        });
    }
    if (riskScore.velocityScore > 0) {
        signals.push({
            factor: "velocity_risk",
            weight: 0.25,
            score: riskScore.velocityScore,
            description: `Payment frequency contributed ${riskScore.velocityScore} points`,
            severity: riskScore.velocityScore > 70
                ? "critical"
                : riskScore.velocityScore > 40
                    ? "high"
                    : "medium",
        });
    }
    return {
        score: riskScore.score,
        level: riskScore.level,
        recommendation: riskScore.level === "BLOCKED"
            ? "DECLINE"
            : riskScore.level === "HIGH"
                ? "REVIEW"
                : "APPROVE",
        signals: signals.sort((a, b) => b.score - a.score),
        summary: {
            total_signals: signals.length,
            critical_signals: signals.filter((s) => s.severity === "critical").length,
            high_signals: signals.filter((s) => s.severity === "high").length,
        },
        rulesTriggered: riskScore.rulesTriggered || [],
    };
}
