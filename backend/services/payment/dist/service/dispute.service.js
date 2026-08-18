"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisputeService = void 0;
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
const cache_service_1 = require("@shared/database/cache-service");
const balanceHelper_1 = require("../utils/balanceHelper");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
class DisputeService {
    constructor(shardRouter, redis, kafka, eventService) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.kafka = kafka;
        this.eventService = eventService;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
    }
    getBalanceField(environment) {
        return environment === "LIVE" ? "liveBalance" : "testBalance";
    }
    // ==================== DISPUTES: CREATE ====================
    /**
     * HTTP-triggered creation. In LIVE, disputes are opened by the customer's
     * bank via Stripe, not by the merchant hitting an endpoint — so this stays
     * TEST-only. See createDisputeFromStripeEvent for the LIVE equivalent.
     */
    async createDispute(input, pathEnvironment) {
        if (pathEnvironment === "live") {
            throw new Error("Disputes cannot be created directly in LIVE mode — they are opened automatically from Stripe dispute events");
        }
        return this.createDisputeInternal(input.transactionId, input.amount, input.reason, {
            environment: "TEST",
            actor: "customer",
            actorType: "CUSTOMER",
        });
    }
    /** Called from the Stripe webhook on `charge.dispute.created`. */
    async createDisputeFromStripeEvent(stripeDispute) {
        const chargeId = typeof stripeDispute.charge === "string"
            ? stripeDispute.charge
            : stripeDispute.charge.id;
        const transaction = await this.shardRouter.executeGlobal((db) => db.transaction.findFirst({
            where: { stripeChargeId: chargeId },
            include: { dispute: true },
        }));
        if (!transaction) {
            logger_1.Logger.error("charge.dispute.created referenced unknown charge", {
                chargeId,
                stripeDisputeId: stripeDispute.id,
            });
            return;
        }
        if (transaction.dispute && transaction.dispute.length > 0) {
            // expected on webhook redelivery — createDisputeInternal's own check
            // would also catch this, but bail early to avoid the log noise.
            logger_1.Logger.info("Dispute already exists for this transaction, skipping", {
                transactionId: transaction.id,
                stripeDisputeId: stripeDispute.id,
            });
            return;
        }
        return this.createDisputeInternal(transaction.id, stripeDispute.amount / 100, // Stripe sends minor units
        stripeDispute.reason, {
            environment: "LIVE",
            actor: "stripe_webhook",
            actorType: "SYSTEM",
            stripeDisputeId: stripeDispute.id,
        });
    }
    async createDisputeInternal(transactionId, amount, reason, source) {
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
            if (transaction.environment !== source.environment) {
                throw new Error(`Cannot dispute ${transaction.environment} transaction from a ${source.environment} source`);
            }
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
                            stripeDisputeId: source.stripeDisputeId ?? null,
                        },
                    });
                    await tx.transaction.update({
                        where: { id: transactionId },
                        data: {
                            status: prisma_1.TransactionStatus.DISPUTE_OPEN,
                        },
                    });
                    await balanceHelper.adjustBalanceOnTx(tx, merchantUserId, balanceField, disputeAmount, {
                        hold: true,
                        reason: "DISPUTE_HOLD",
                        metadata: { disputeId: newDispute.id },
                    });
                    await this.eventService.recordInTx(tx, {
                        transactionId,
                        merchantId: transaction.merchantId,
                        type: prisma_1.PaymentEventType.DISPUTE_OPENED,
                        source: source.actorType === "SYSTEM"
                            ? prisma_1.PaymentEventSource.WEBHOOK
                            : prisma_1.PaymentEventSource.API,
                        provider: source.stripeDisputeId ? "STRIPE" : undefined,
                        providerEventId: source.stripeDisputeId,
                        status: "OPEN",
                        metadata: {
                            disputeId: newDispute.id,
                            amount: disputeAmount,
                            reason,
                        },
                    });
                    return newDispute;
                });
            });
            logger_1.AuditLogger.audit("disputed.created", {
                actor: source.actor,
                actorType: source.actorType,
                disputeId: dispute.id,
                merchantId: transaction.merchantId,
                environment: dispute.environment,
            });
            const shouldPublishEvents = system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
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
    // ==================== DISPUTES: RESOLVE ====================
    /** HTTP-triggered resolution (TEST — an admin/merchant decides the outcome). */
    async resolveDispute(disputeId, outcome, pathEnvironment) {
        const result = await this.resolveDisputeInternal({ disputeId }, outcome, "admin", "ADMIN");
        if (result.data.environment !== (pathEnvironment === "live" ? "LIVE" : "TEST")) {
            throw new Error(`Environment mismatch: dispute is ${result.data.environment}, request is ${pathEnvironment.toUpperCase()}`);
        }
        return result;
    }
    /** Called from the Stripe webhook on `charge.dispute.closed`. */
    async resolveDisputeFromStripeEvent(stripeDispute) {
        const outcome = this.mapStripeDisputeOutcome(stripeDispute.status);
        if (!outcome) {
            // e.g. "warning_needs_response", "under_review" — not a terminal state yet
            logger_1.Logger.info("Stripe dispute updated with a non-terminal status, ignoring", {
                stripeDisputeId: stripeDispute.id,
                status: stripeDispute.status,
            });
            return;
        }
        return this.resolveDisputeInternal({ stripeDisputeId: stripeDispute.id }, outcome, "stripe_webhook", "SYSTEM");
    }
    mapStripeDisputeOutcome(status) {
        if (status === "won")
            return "MERCHANT_WON";
        if (status === "lost")
            return "CUSTOMER_WON";
        return undefined;
    }
    async resolveDisputeInternal(lookup, outcome, actor, actorType) {
        const dispute = await this.shardRouter.executeGlobal((db) => db.dispute.findFirst({
            where: lookup.disputeId
                ? { id: lookup.disputeId }
                : { stripeDisputeId: lookup.stripeDisputeId },
            include: {
                merchant: { select: { userId: true } },
                transaction: true,
            },
        }));
        if (!dispute)
            throw new Error("Dispute not found");
        const lockKey = `dispute:resolve:${dispute.id}`;
        const lock = await this.redis.acquireLock(lockKey, 60);
        if (!lock)
            throw new Error("Dispute resolution in progress");
        try {
            if (dispute.status !== prisma_1.DisputeStatus.OPEN) {
                // idempotent — Stripe redelivers webhooks, and a duplicate resolve
                // call shouldn't double-release/double-charge the balance.
                return {
                    data: dispute,
                    message: "Dispute already resolved",
                    alreadyResolved: true,
                };
            }
            const merchantUserId = dispute.merchant.userId;
            const balanceField = this.getBalanceField(dispute.environment);
            const balanceHelper = new balanceHelper_1.BalanceHelper(this.shardRouter);
            const resolvedDispute = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                return db.$transaction(async (tx) => {
                    const updatedDispute = await tx.dispute.update({
                        where: { id: dispute.id },
                        data: { status: outcome, resolvedAt: new Date() },
                    });
                    await this.eventService.recordInTx(tx, {
                        transactionId: dispute.transactionId,
                        merchantId: dispute.merchantId,
                        type: prisma_1.PaymentEventType.DISPUTE_RESOLVED,
                        source: actorType === "SYSTEM"
                            ? prisma_1.PaymentEventSource.WEBHOOK
                            : prisma_1.PaymentEventSource.API,
                        status: outcome,
                        metadata: {
                            disputeId: dispute.id,
                            amount: Number(dispute.amount),
                        },
                    });
                    const txnId = dispute.transactionId;
                    if (outcome === "CUSTOMER_WON") {
                        await balanceHelper.adjustBalanceOnTx(tx, merchantUserId, balanceField, parseFloat(dispute.amount.toString()), {
                            hold: false,
                            reason: "DISPUTE_RELEASE",
                            metadata: { disputeId: dispute.id },
                        });
                        await tx.transaction.update({
                            where: { id: txnId },
                            data: { status: prisma_1.TransactionStatus.CHARGEBACK },
                        });
                    }
                    else if (outcome === "MERCHANT_WON") {
                        await tx.transaction.update({
                            where: { id: txnId },
                            data: { status: prisma_1.TransactionStatus.SUCCEEDED },
                        });
                    }
                    return updatedDispute;
                });
            });
            logger_1.AuditLogger.audit("dispute.resolved", {
                actor,
                actorType,
                disputeId: resolvedDispute.id,
                outcome,
                environment: resolvedDispute.environment,
            });
            const shouldPublishEvents = system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
            if (shouldPublishEvents) {
                try {
                    await this.kafka.publishDisputeResolved(dispute.id, dispute.transactionId, dispute.merchantId, outcome, dispute.environment);
                    logger_1.Logger.info("Dispute resolved event published", {
                        disputeId: dispute.id,
                        outcome,
                    });
                }
                catch (kafkaError) {
                    logger_1.Logger.error("Failed to publish dispute resolved event", {
                        error: kafkaError.message,
                        disputeId: dispute.id,
                    });
                }
            }
            return {
                data: resolvedDispute,
                message: `Dispute resolved as ${outcome}`,
                alreadyResolved: false,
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
