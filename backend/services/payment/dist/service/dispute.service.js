"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisputeService = void 0;
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
const risk_service_1 = require("../risk/risk.service");
// import { WebhookService } from "@shared/domain/webhook/webhook.service";
const cache_service_1 = require("../cache/cache.service");
const balanceHelper_1 = require("../utils/balanceHelper");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
class DisputeService {
    constructor(shardRouter, redis, kafka) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.kafka = kafka;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
        risk_service_1.RiskScoringService.initialize(shardRouter, redis);
        // WebhookService.initialize(shardRouter, redis);
        system_flag_guard_1.SystemFlagGuard.initialize();
    }
    /** get balance for specific environment */
    getBalanceField(environment) {
        return environment === "LIVE" ? "liveBalance" : "testBalance";
    }
    // ==================== DISPUTES ====================
    async createDispute(input, pathEnvironment) {
        const { transactionId, amount, reason } = input;
        const lockKey = `dispute:create:${transactionId}`;
        const lock = await this.redis.acquireLock(lockKey, 60);
        if (!lock)
            throw new Error("Dispute already in progress");
        try {
            const transaction = await this.shardRouter.executeGlobal(async (db) => {
                return db.transaction.findUnique({
                    where: { id: transactionId },
                    include: { merchant: true, dispute: true },
                });
            });
            if (!transaction)
                throw new Error("Transaction not found");
            const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
            if (txnEnv !== pathEnvironment)
                throw new Error(`Cannot dispute ${transaction.environment}, transaction in ${pathEnvironment.toUpperCase()} environment`);
            if (transaction.status !== prisma_1.TransactionStatus.SUCCEEDED)
                throw new Error("Can only dispute succeeded transactions");
            if (transaction.dispute && transaction.dispute.length > 0)
                throw new Error("Transaction already has an active dispute");
            const merchantUserId = transaction.merchant.userId;
            const environment = transaction.environment;
            const disputeAmount = amount || parseFloat(transaction.amount.toString());
            const balanceField = this.getBalanceField(environment);
            const balanceHelper = new balanceHelper_1.BalanceHelper(this.shardRouter);
            const dispute = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                return db.$transaction(async (tx) => {
                    const newDispute = await tx.dispute.create({
                        data: {
                            transactionId,
                            merchantId: transaction.merchantId,
                            amount: new library_1.Decimal(disputeAmount),
                            environment,
                            reason,
                            status: prisma_1.DisputeStatus.OPEN,
                        },
                    });
                    await balanceHelper.adjustBalanceOnTx(tx, merchantUserId, balanceField, disputeAmount, {
                        hold: true,
                        reason: "DISPUTE_HOLD",
                        metadata: { disputeId: newDispute.id },
                    });
                    return newDispute;
                });
            });
            logger_1.AuditLogger.audit("disputed.created", {
                actor: "customer",
                actorType: "CUSTOMER",
                disputeId: dispute.id,
                merchantId: transaction.merchantId,
                environment: dispute.environment,
            });
            // 🔥 PUBLISH DISPUTE EVENT
            const shouldPublishEvents = await system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
            if (shouldPublishEvents) {
                try {
                    await this.kafka.publishDisputeCreated(dispute.id, transactionId, transaction.merchantId, disputeAmount, transaction.currency, reason, dispute.environment);
                    logger_1.Logger.info("Dispute created event published", {
                        disputeId: dispute.id,
                    });
                }
                catch (kafkaError) {
                    logger_1.Logger.error("Failed to publish dispute event", {
                        error: kafkaError.message,
                        disputeId: dispute.id,
                    });
                }
            }
            return {
                data: dispute,
                message: "Dispute created and funds held successfully",
            };
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    async resolveDispute(disputeId, outcome, pathEnvironment) {
        const lockKey = `dispute:resolve:${disputeId}`;
        const lock = await this.redis.acquireLock(lockKey, 60);
        if (!lock)
            throw new Error("Dispute resolution in progress");
        try {
            const dispute = await this.shardRouter.executeGlobal(async (db) => {
                return db.dispute.findUnique({
                    where: { id: disputeId },
                    include: { merchant: true, transaction: true },
                });
            });
            if (!dispute)
                throw new Error("Dispute not found");
            const disputeEnv = dispute.environment === "LIVE" ? "live" : "test";
            if (disputeEnv !== pathEnvironment)
                throw new Error(`Cannot dispute ${dispute.environment}, transaction in ${pathEnvironment.toUpperCase()} environment`);
            if (dispute.status !== prisma_1.DisputeStatus.OPEN)
                throw new Error("Dispute already resolved");
            const merchantUserId = dispute.merchant.userId;
            const balanceField = this.getBalanceField(dispute.environment);
            const balanceHelper = new balanceHelper_1.BalanceHelper(this.shardRouter);
            const resolvedDispute = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                return db.$transaction(async (tx) => {
                    const updatedDispute = await tx.dispute.update({
                        where: { id: disputeId },
                        data: { status: outcome, resolvedAt: new Date() },
                    });
                    const txnId = dispute.transactionId;
                    if (outcome === "LOST") {
                        await balanceHelper.adjustBalanceOnTx(tx, merchantUserId, balanceField, parseFloat(dispute.amount.toString()), {
                            hold: false,
                            reason: "DISPUTE_RELEASE",
                            metadata: { disputeId: disputeId },
                        });
                        await tx.transaction.update({
                            where: { id: txnId },
                            data: { status: prisma_1.TransactionStatus.DISPUTED },
                        });
                    }
                    else if (outcome === "WON") {
                        await tx.transaction.update({
                            where: { id: txnId },
                            data: { status: prisma_1.TransactionStatus.SUCCEEDED },
                        });
                    }
                    return updatedDispute;
                });
            });
            logger_1.AuditLogger.audit("dispute.resolved", {
                actor: "admin",
                actorType: "ADMIN",
                disputeId: resolvedDispute.id,
                outcome,
                environment: resolvedDispute.environment,
            });
            // PUBLISH DISPUTE RESOLVED EVENT
            const shouldPublishEvents = await system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
            if (shouldPublishEvents) {
                try {
                    await this.kafka.publishDisputeResolved(disputeId, dispute.transactionId, dispute.merchantId, outcome, dispute.environment);
                    logger_1.Logger.info("Dispute resolved event published", {
                        disputeId,
                        outcome,
                    });
                }
                catch (kafkaError) {
                    logger_1.Logger.error("Failed to publish dispute resolved event", {
                        error: kafkaError.message,
                        disputeId,
                    });
                }
            }
            return {
                data: resolvedDispute,
                message: `Dispute resolved as ${outcome}`,
            };
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    async getDisputes(merchantId, pathEnvironment, status) {
        const env = pathEnvironment === "live" ? "LIVE" : "TEST";
        const disputes = await this.shardRouter.executeGlobal(async (db) => {
            return db.dispute.findMany({
                where: {
                    merchantId,
                    environment: env,
                    ...(status ? { status } : {}),
                },
                include: {
                    merchant: true,
                    transaction: true,
                },
                orderBy: { createdAt: "desc" },
            });
        });
        return disputes;
    }
}
exports.DisputeService = DisputeService;
