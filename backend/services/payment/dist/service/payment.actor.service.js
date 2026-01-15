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
class PaymentActorService {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
    }
    /**
     * Find or create a PaymentActor based on identity signals.
     * This is the KEY function for anonymous payment handling.
     */
    async findOrCreatePaymentActor(identifiers, shardKey) {
        const { deviceFingerprint, ipAddress, bankAccountNumber, senderName, country, userAgent, } = identifiers;
        // Hash sensitive data
        const bankAccountHash = bankAccountNumber
            ? this.hashIdentifier(bankAccountNumber)
            : undefined;
        const senderNameHash = senderName
            ? this.hashIdentifier(senderName.toLowerCase().trim())
            : undefined;
        // fall back to deviceFingerprint or IP for card payments
        const key = shardKey ||
            bankAccountHash ||
            deviceFingerprint ||
            ipAddress ||
            crypto_1.default.randomUUID();
        // try to find existing actor
        const existingActor = await this.shardRouter.executeScoped(key, async (db) => {
            // priority 1: Match by bank account (strongest signal for bank transfers)
            if (bankAccountHash) {
                const actor = await db.paymentActor.findFirst({
                    where: { bankAccountHash },
                });
                if (actor)
                    return actor;
            }
            // priority 2: Match by device + IP combo (for card payments)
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
            // priority 3: Match by device only
            if (deviceFingerprint) {
                const actor = await db.paymentActor.findFirst({
                    where: { deviceFingerprint },
                    orderBy: { lastSeenAt: "desc" },
                });
                if (actor)
                    return actor;
            }
            return null;
        });
        if (existingActor) {
            // update last seen
            await this.shardRouter.executeScoped(key, async (db) => {
                await db.paymentActor.update({
                    where: { id: existingActor.id },
                    data: { lastSeenAt: new Date() },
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
        logger_1.Logger.info("Created new payment actor", {
            actorId: newActor.id,
            hasBankAccount: !!bankAccountHash,
            hasDevice: !!deviceFingerprint,
        });
        return { id: newActor.id, isNew: true };
    }
    /** update actor's risk metrics after a transaction */
    async updateActorMetrics(merchantUserId, actorId, amount, riskScore, success) {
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
            await db.paymentActor.update({
                where: { id: actorId },
                data: {
                    totalPaid: newTotalPaid,
                    transactionCount: newCount,
                    riskScore: newRiskScore,
                    riskLevel,
                    lastSeenAt: new Date(),
                },
            });
            logger_1.Logger.info("Updated payment actor metrics", {
                actorId,
                newRiskScore,
                riskLevel,
                transactionCount: newCount,
            });
        });
    }
    /** block a payment actor (e.g., after fraud detection) */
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
        logger_1.Logger.warn("Blocked payment actor", { actorId, reason });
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
    /** hash identifier (bank account, name) consistently */
    hashIdentifier(value) {
        return crypto_1.default.createHash("sha256").update(value).digest("hex");
    }
}
exports.PaymentActorService = PaymentActorService;
