"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RefundService = void 0;
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
const risk_service_1 = require("../risk/risk.service");
// import { WebhookService } from "@shared/domain/webhook/webhook.service";
const cache_service_1 = require("../cache/cache.service");
const balanceHelper_1 = require("../utils/balanceHelper");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
class RefundService {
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
    // ==================== REFUNDS ====================
    async createRefund(input, pathEnvironment) {
        const { transactionId, amount, reason, notes } = input;
        const lockKey = `refund:create:${transactionId}`;
        const lock = await this.redis.acquireLock(lockKey, 60);
        if (!lock)
            throw new Error("Refund already in progress");
        try {
            const transaction = await this.shardRouter.executeGlobal(async (db) => {
                return db.transaction.findUnique({
                    where: { id: transactionId },
                    include: { merchant: true },
                });
            });
            if (!transaction)
                throw new Error("Transaction not found");
            const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
            if (txnEnv !== pathEnvironment)
                throw new Error(`Cannot refund ${transaction.environment}, transaction in ${pathEnvironment.toUpperCase()} environment`);
            const merchantUserId = transaction.merchant.userId;
            const balanceField = this.getBalanceField(transaction.environment);
            const refundAmount = amount || parseFloat(transaction.amount.toString());
            const balanceHelper = new balanceHelper_1.BalanceHelper(this.shardRouter);
            const createdRefund = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                return db.$transaction(async (tx) => {
                    const txn = await tx.transaction.findUnique({
                        where: { id: transactionId },
                        include: { merchant: true },
                    });
                    if (!txn)
                        throw new Error("Transaction not found");
                    if (txn.status !== "SUCCEEDED")
                        throw new Error("Can only refund succeeded transactions");
                    const existingRefunds = await tx.refund.findMany({
                        where: {
                            transactionId,
                            status: { in: ["PENDING", "SUCCEEDED"] },
                        },
                    });
                    const totalRefunded = existingRefunds.reduce((sum, r) => sum + parseFloat(r.amount.toString()), 0);
                    if (totalRefunded + refundAmount >
                        parseFloat(txn.amount.toString()))
                        throw new Error("Total refunds would exceed transaction amount");
                    const createdRefund = await tx.refund.create({
                        data: {
                            transactionId,
                            merchantId: txn.merchantId,
                            amount: new library_1.Decimal(refundAmount),
                            environment: txn.environment,
                            reason,
                            notes,
                            status: "PENDING",
                        },
                    });
                    await balanceHelper.adjustBalanceOnTx(tx, merchantUserId, balanceField, refundAmount, {
                        hold: false,
                        reason: `REFUND for transaction ${transactionId}`,
                        metadata: { refundId: createdRefund.id },
                    });
                    await tx.refund.update({
                        where: { id: createdRefund.id },
                        data: { status: "SUCCEEDED", processedAt: new Date() },
                    });
                    return createdRefund;
                });
            });
            const db = this.shardRouter.getClient(merchantUserId);
            const updatedTransaction = await db.transaction.findUnique({
                where: { id: transactionId },
                select: { amount: true, refundedAmount: true },
            });
            if (updatedTransaction) {
                const totalAmount = parseFloat(updatedTransaction.amount.toString());
                const totalRefunded = parseFloat(updatedTransaction.refundedAmount.toString()) +
                    refundAmount;
                const status = totalRefunded >= totalAmount
                    ? "REFUNDED"
                    : totalRefunded > 0
                        ? "PARTIALLY_REFUNDED"
                        : "SUCCEEDED";
                await db.transaction.update({
                    where: { id: transactionId },
                    data: { refundedAmount: { increment: refundAmount }, status },
                });
            }
            logger_1.AuditLogger.audit("payment.refunded", {
                actor: "merchant",
                actorType: "MERCHANT",
                merchantId: transaction.merchantId,
                refundId: createdRefund.id,
                environment: transaction.environment,
            });
            // 🔥 PUBLISH REFUND EVENT
            const shouldPublishEvents = await system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
            if (shouldPublishEvents) {
                try {
                    await this.kafka.publishRefundCreated(createdRefund.id, transactionId, transaction.merchantId, refundAmount, transaction.currency, reason, transaction.environment);
                    logger_1.Logger.info("Refund created event published", {
                        refundId: createdRefund.id,
                    });
                }
                catch (kafkaError) {
                    logger_1.Logger.error("Failed to publish refund event", {
                        error: kafkaError.message,
                        refundId: createdRefund.id,
                    });
                }
            }
            return {
                refund: createdRefund,
                refundAmount: parseFloat(createdRefund.amount.toString()),
            };
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    async getRefunds(merchantId, userId, pathEnvironment, filters) {
        const environment = pathEnvironment === "live" ? "LIVE" : "TEST";
        const limit = filters?.limit || 50;
        const offset = filters?.offset || 0;
        return this.shardRouter.executeScoped(userId, async (db) => {
            const where = {
                merchantId,
                environment,
            };
            if (filters?.status) {
                where.status = filters.status;
            }
            if (filters?.transactionId) {
                where.transactionId = filters.transactionId;
            }
            if (filters?.startDate || filters?.endDate) {
                where.createdAt = {};
                if (filters.startDate) {
                    where.createdAt.gte = new Date(filters.startDate);
                }
                if (filters.endDate) {
                    where.createdAt.lte = new Date(filters.endDate);
                }
            }
            const [refunds, total] = await Promise.all([
                db.refund.findMany({
                    where,
                    include: {
                        transaction: {
                            select: {
                                id: true,
                                amount: true,
                                currency: true,
                                status: true,
                            },
                        },
                    },
                    orderBy: { createdAt: "desc" },
                    take: limit,
                    skip: offset,
                }),
                db.refund.count({ where }),
            ]);
            return {
                refunds: refunds.map((refund) => ({
                    id: refund.id,
                    transactionId: refund.transactionId,
                    amount: parseFloat(refund.amount.toString()),
                    currency: refund.transaction.currency,
                    status: refund.status,
                    reason: refund.reason,
                    notes: refund.notes,
                    environment: refund.environment,
                    createdAt: refund.createdAt,
                    processedAt: refund.processedAt,
                    transaction: {
                        id: refund.transaction.id,
                        amount: parseFloat(refund.transaction.amount.toString()),
                        status: refund.transaction.status,
                    },
                })),
                total,
                limit,
                offset,
            };
        });
    }
    async getRefundById(refundId, merchantId, userId, pathEnvironment) {
        const environment = pathEnvironment === "live" ? "LIVE" : "TEST";
        return this.shardRouter.executeScoped(userId, async (db) => {
            const refund = await db.refund.findFirst({
                where: {
                    id: refundId,
                    merchantId,
                    environment,
                },
                include: {
                    transaction: {
                        select: {
                            id: true,
                            amount: true,
                            currency: true,
                            status: true,
                            paymentMethod: true,
                            createdAt: true,
                        },
                    },
                },
            });
            if (!refund)
                throw new Error("Refund not found");
            return {
                id: refund.id,
                transactionId: refund.transactionId,
                amount: parseFloat(refund.amount.toString()),
                currency: refund.transaction.currency,
                status: refund.status,
                reason: refund.reason,
                notes: refund.notes,
                environment: refund.environment,
                createdAt: refund.createdAt,
                processedAt: refund.processedAt,
                transaction: {
                    id: refund.transaction.id,
                    amount: parseFloat(refund.transaction.amount.toString()),
                    status: refund.transaction.status,
                    paymentMethod: refund.transaction.paymentMethod,
                    createdAt: refund.transaction.createdAt,
                },
            };
        });
    }
}
exports.RefundService = RefundService;
