"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RefundService = void 0;
/** backend/services/payment/src/refund.service.ts */
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
const cache_service_1 = require("@shared/database/cache-service");
const balance_helper_1 = require("@shared/utils/balance.helper");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const refund_gateway_1 = require("../gateway/refund.gateway");
class RefundService {
    constructor(shardRouter, redis, kafka, stripeService, eventService) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.kafka = kafka;
        this.stripeService = stripeService;
        this.eventService = eventService;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
        this.liveGateway = new refund_gateway_1.StripeRefundGateway(this.stripeService);
        this.testGateway = new refund_gateway_1.SimulatedRefundGateway();
    }
    getBalanceField(environment) {
        return environment === "LIVE" ? "liveBalance" : "testBalance";
    }
    getGateway(environment) {
        return environment === "LIVE" ? this.liveGateway : this.testGateway;
    }
    // async createRefund(
    //   input: RefundPaymentInput,
    //   pathEnvironment: "test" | "live",
    // ) {
    //   const { transactionId, amount, reason, notes } = input;
    //   const lockKey = `refund:create:${transactionId}`;
    //   const lock = await this.redis.acquireLock(lockKey, 60);
    //   if (!lock) throw new Error("Refund already in progress");
    //   try {
    //     const transaction = await this.shardRouter.executeGlobal(async (db) => {
    //       return db.transaction.findUnique({
    //         where: { id: transactionId },
    //         include: { merchant: true },
    //       });
    //     });
    //     if (!transaction) throw new Error("Transaction not found");
    //     const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
    //     if (txnEnv !== pathEnvironment)
    //       throw new Error(
    //         `Cannot refund ${
    //           transaction.environment
    //         }, transaction in ${pathEnvironment.toUpperCase()} environment`,
    //       );
    //     if (
    //       transaction.status !== "SUCCEEDED" &&
    //       transaction.status !== "PARTIALLY_REFUNDED"
    //     ) {
    //       throw new Error("Can only refund succeeded transactions");
    //     }
    //     const merchantUserId = transaction.merchant.userId;
    //     const balanceField = this.getBalanceField(transaction.environment);
    //     const refundAmount = amount || parseFloat(transaction.amount.toString());
    //     const existingRefunds = await this.shardRouter.executeScoped(
    //       merchantUserId,
    //       (db) =>
    //         db.refund.findMany({
    //           where: {
    //             transactionId,
    //             status: { in: ["PENDING", "SUCCEEDED"] },
    //           },
    //         }),
    //     );
    //     const totalRefunded = existingRefunds.reduce(
    //       (sum, r) => sum + parseFloat(r.amount.toString()),
    //       0,
    //     );
    //     if (
    //       totalRefunded + refundAmount >
    //       parseFloat(transaction.amount.toString())
    //     )
    //       throw new Error("Total refunds would exceed transaction amount");
    //     const internalRefundId = crypto.randomUUID();
    //     const gateway = this.getGateway(transaction.environment);
    //     this.eventService
    //       .record(merchantUserId, {
    //         transactionId,
    //         merchantId: transaction.merchantId,
    //         type: PaymentEventType.PROVIDER_REQUEST,
    //         source: PaymentEventSource.GATEWAY,
    //         provider: "STRIPE",
    //         message: "refund",
    //         metadata: { amount: refundAmount },
    //       })
    //       .catch(() => {});
    //     const gatewayResult = await gateway.createRefund({
    //       chargeId: transaction.stripeChargeId ?? "",
    //       amount: refundAmount,
    //       currency: transaction.currency,
    //       internalRefundId,
    //       reason,
    //     });
    //     this.eventService
    //       .record(merchantUserId, {
    //         transactionId,
    //         merchantId: transaction.merchantId,
    //         type: PaymentEventType.PROVIDER_RESPONSE,
    //         source: PaymentEventSource.GATEWAY,
    //         provider: "STRIPE",
    //         providerRequestId: gatewayResult.gatewayRefundId ?? undefined,
    //         status: gatewayResult.status,
    //         message: "refund",
    //         metadata: { failureReason: gatewayResult.failureReason },
    //       })
    //       .catch(() => {});
    //     if (!gatewayResult.success && gatewayResult.status === "failed") {
    //       throw new Error(
    //         gatewayResult.failureReason ||
    //           "Refund was rejected by the payment gateway",
    //       );
    //     }
    //     const refundStatus: RefundStatus =
    //       gatewayResult.status === "succeeded" ? "SUCCEEDED" : "PENDING";
    //     const balanceHelper = new BalanceHelper(this.shardRouter);
    //     const createdRefund = await this.shardRouter.executeScoped(
    //       merchantUserId,
    //       async (db) => {
    //         return db.$transaction(async (tx) => {
    //           const txn = await tx.transaction.findUnique({
    //             where: { id: transactionId },
    //           });
    //           if (!txn) throw new Error("Transaction not found");
    //           if (
    //             txn.status !== "SUCCEEDED" &&
    //             txn.status !== "PARTIALLY_REFUNDED"
    //           ) {
    //             throw new Error("Can only refund succeeded transactions");
    //           }
    //           const refund = await tx.refund.create({
    //             data: {
    //               id: internalRefundId,
    //               transactionId,
    //               merchantId: txn.merchantId,
    //               amount: new Decimal(refundAmount),
    //               environment: txn.environment,
    //               reason,
    //               notes,
    //               status: refundStatus,
    //               stripeRefundId: gatewayResult.gatewayRefundId || null,
    //               processedAt: refundStatus === "SUCCEEDED" ? new Date() : null,
    //             },
    //           });
    //           await this.eventService.recordInTx(tx, {
    //             transactionId,
    //             paymentIntentId: undefined,
    //             merchantId: txn.merchantId,
    //             type: PaymentEventType.REFUND_CREATED,
    //             source: PaymentEventSource.API,
    //             status: refundStatus,
    //             metadata: { refundId: refund.id, amount: refundAmount },
    //           });
    //           if (refundStatus === "SUCCEEDED") {
    //             await balanceHelper.adjustBalanceOnTx(
    //               tx,
    //               merchantUserId,
    //               balanceField,
    //               refundAmount,
    //               {
    //                 hold: false,
    //                 reason: `REFUND for transaction ${transactionId}`,
    //                 metadata: { refundId: refund.id },
    //               },
    //             );
    //             await this.eventService.recordInTx(tx, {
    //               transactionId,
    //               merchantId: txn.merchantId,
    //               type: PaymentEventType.REFUND_SUCCEEDED,
    //               source: PaymentEventSource.SYSTEM,
    //               metadata: { refundId: refund.id, amount: refundAmount },
    //             });
    //             const newTotalRefunded = totalRefunded + refundAmount;
    //             const newStatus =
    //               newTotalRefunded >= parseFloat(txn.amount.toString())
    //                 ? "REFUNDED"
    //                 : "PARTIALLY_REFUNDED";
    //             await tx.transaction.update({
    //               where: { id: transactionId },
    //               data: {
    //                 refundedAmount: { increment: refundAmount },
    //                 status: newStatus,
    //               },
    //             });
    //           }
    //           return refund;
    //         });
    //       },
    //     );
    //     AuditLogger.audit("payment.refunded", {
    //       actor: "merchant",
    //       actorType: "MERCHANT",
    //       merchantId: transaction.merchantId,
    //       refundId: createdRefund.id,
    //       environment: transaction.environment,
    //       status: refundStatus,
    //     });
    //     if (refundStatus === "SUCCEEDED") {
    //       await this.publishRefundCreatedEvent(
    //         createdRefund.id,
    //         transactionId,
    //         transaction.merchantId,
    //         refundAmount,
    //         transaction.currency,
    //         reason,
    //         transaction.environment,
    //       );
    //     }
    //     return {
    //       refund: createdRefund,
    //       refundAmount: parseFloat(createdRefund.amount.toString()),
    //       status: refundStatus,
    //     };
    //   } finally {
    //     await this.redis.releaseLock(lockKey, lock);
    //   }
    // }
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
                throw new Error(`Cannot refund ${transaction.environment} transaction in ${pathEnvironment.toUpperCase()} environment`);
            if (transaction.status !== "SUCCEEDED" &&
                transaction.status !== "PARTIALLY_REFUNDED") {
                throw new Error("Can only refund succeeded transactions");
            }
            const merchantUserId = transaction.merchant.userId;
            const balanceField = this.getBalanceField(transaction.environment);
            const refundAmount = amount || parseFloat(transaction.amount.toString());
            const existingRefunds = await this.shardRouter.executeScoped(merchantUserId, (db) => db.refund.findMany({
                where: {
                    transactionId,
                    status: { in: ["PENDING", "SUCCEEDED"] },
                },
            }));
            const totalRefunded = existingRefunds.reduce((sum, r) => sum + parseFloat(r.amount.toString()), 0);
            if (totalRefunded + refundAmount >
                parseFloat(transaction.amount.toString()))
                throw new Error("Total refunds would exceed transaction amount");
            const internalRefundId = crypto_1.default.randomUUID();
            const gateway = this.getGateway(transaction.environment);
            await this.eventService
                .record(merchantUserId, {
                transactionId,
                merchantId: transaction.merchantId,
                type: prisma_1.PaymentEventType.PROVIDER_REQUEST,
                source: prisma_1.PaymentEventSource.GATEWAY,
                provider: "STRIPE",
                message: "refund",
                metadata: { amount: refundAmount },
            })
                .catch(() => { });
            const gatewayResult = await gateway.createRefund({
                chargeId: transaction.stripeChargeId ?? "",
                amount: refundAmount,
                currency: transaction.currency,
                internalRefundId,
                reason,
            });
            await this.eventService
                .record(merchantUserId, {
                transactionId,
                merchantId: transaction.merchantId,
                type: prisma_1.PaymentEventType.PROVIDER_RESPONSE,
                source: prisma_1.PaymentEventSource.GATEWAY,
                provider: "STRIPE",
                providerRequestId: gatewayResult.gatewayRefundId ?? undefined,
                status: gatewayResult.status,
                message: "refund",
                metadata: { failureReason: gatewayResult.failureReason },
            })
                .catch(() => { });
            if (!gatewayResult.success && gatewayResult.status === "failed") {
                throw new Error(gatewayResult.failureReason ||
                    "Refund was rejected by the payment gateway");
            }
            const refundStatus = gatewayResult.status === "succeeded" ? "SUCCEEDED" : "PENDING";
            const createdRefund = await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                return db.$transaction(async (tx) => {
                    const txn = await tx.transaction.findUnique({
                        where: { id: transactionId },
                    });
                    if (!txn)
                        throw new Error("Transaction not found");
                    if (txn.status !== "SUCCEEDED" &&
                        txn.status !== "PARTIALLY_REFUNDED") {
                        throw new Error("Can only refund succeeded transactions");
                    }
                    // Create refund record
                    const refund = await tx.refund.create({
                        data: {
                            id: internalRefundId,
                            transactionId,
                            merchantId: txn.merchantId,
                            amount: new library_1.Decimal(refundAmount),
                            environment: txn.environment,
                            reason,
                            notes,
                            status: refundStatus,
                            stripeRefundId: gatewayResult.gatewayRefundId || null,
                            processedAt: refundStatus === "SUCCEEDED" ? new Date() : null,
                        },
                    });
                    if (refundStatus === "SUCCEEDED") {
                        const merchant = await tx.merchant.findUnique({
                            where: { userId: merchantUserId },
                        });
                        if (!merchant)
                            throw new Error("Merchant not found");
                        const currentBalance = parseFloat(merchant[balanceField].toString());
                        if (currentBalance < refundAmount) {
                            throw new Error("Insufficient balance for refund");
                        }
                        const newBalance = currentBalance - refundAmount;
                        // Update merchant balance
                        await tx.merchant.update({
                            where: { id: merchant.id },
                            data: {
                                [balanceField]: new library_1.Decimal(newBalance),
                            },
                        });
                        // Log balance change
                        await tx.balanceLog.create({
                            data: {
                                merchantId: merchant.id,
                                amount: new library_1.Decimal(-refundAmount),
                                balanceBefore: new library_1.Decimal(currentBalance),
                                balanceAfter: new library_1.Decimal(newBalance),
                                environment: transaction.environment,
                                reason: `REFUND for transaction ${transactionId}`,
                                metadata: { refundId: refund.id },
                            },
                        });
                        const newTotalRefunded = totalRefunded + refundAmount;
                        const newStatus = newTotalRefunded >= parseFloat(txn.amount.toString())
                            ? "REFUNDED"
                            : "PARTIALLY_REFUNDED";
                        await tx.transaction.update({
                            where: { id: transactionId },
                            data: {
                                refundedAmount: { increment: refundAmount },
                                status: newStatus,
                            },
                        });
                    }
                    return refund;
                }, {
                    maxWait: 5000,
                    timeout: 15000,
                });
            });
            await this.eventService
                .record(merchantUserId, {
                transactionId,
                merchantId: transaction.merchantId,
                type: prisma_1.PaymentEventType.REFUND_CREATED,
                source: prisma_1.PaymentEventSource.API,
                status: refundStatus,
                metadata: { refundId: createdRefund.id, amount: refundAmount },
            })
                .catch(() => { });
            if (refundStatus === "SUCCEEDED") {
                await this.eventService
                    .record(merchantUserId, {
                    transactionId,
                    merchantId: transaction.merchantId,
                    type: prisma_1.PaymentEventType.REFUND_SUCCEEDED,
                    source: prisma_1.PaymentEventSource.SYSTEM,
                    metadata: { refundId: createdRefund.id, amount: refundAmount },
                })
                    .catch(() => { });
            }
            logger_1.AuditLogger.audit("payment.refunded", {
                actor: "merchant",
                actorType: "MERCHANT",
                merchantId: transaction.merchantId,
                refundId: createdRefund.id,
                environment: transaction.environment,
                status: refundStatus,
            });
            if (refundStatus === "SUCCEEDED") {
                await this.publishRefundCreatedEvent(createdRefund.id, transactionId, transaction.merchantId, refundAmount, transaction.currency, reason, transaction.environment);
            }
            return {
                refund: createdRefund,
                refundAmount: parseFloat(createdRefund.amount.toString()),
                status: refundStatus,
            };
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    /**
     * Called from the Stripe webhook on `refund.updated` — settles a refund
     * that was left PENDING by createRefund(). Safe to call twice: the
     * conditional updateMany means a second delivery of the same event is a
     * no-op.
     */
    async finalizeRefund(stripeRefund) {
        const lockKey = `refund:finalize:${stripeRefund.id}`;
        const lock = await this.redis.acquireLock(lockKey, 60);
        if (!lock) {
            logger_1.Logger.warn("Refund finalization already in progress, skipping", {
                stripeRefundId: stripeRefund.id,
            });
            return;
        }
        try {
            const refund = await this.shardRouter.executeGlobal((db) => db.refund.findFirst({
                where: { stripeRefundId: stripeRefund.id },
                include: { merchant: true, transaction: true },
            }));
            if (!refund) {
                logger_1.Logger.warn("refund.updated webhook referenced unknown refund", {
                    stripeRefundId: stripeRefund.id,
                });
                return;
            }
            if (refund.status !== "PENDING") {
                // already finalized — expected on a duplicate webhook delivery
                return;
            }
            const succeeded = stripeRefund.status === "succeeded";
            const finalStatus = succeeded ? "SUCCEEDED" : "FAILED";
            const merchantUserId = refund.merchant.userId;
            const balanceField = this.getBalanceField(refund.environment);
            const refundAmount = parseFloat(refund.amount.toString());
            const balanceHelper = new balance_helper_1.BalanceHelper(this.shardRouter);
            await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                await db.$transaction(async (tx) => {
                    const updated = await tx.refund.updateMany({
                        where: { id: refund.id, status: "PENDING" },
                        data: { status: finalStatus, processedAt: new Date() },
                    });
                    if (updated.count === 0)
                        return; // lost the race — already finalized
                    await this.eventService.recordInTx(tx, {
                        transactionId: refund.transactionId,
                        merchantId: refund.merchantId,
                        type: succeeded
                            ? prisma_1.PaymentEventType.REFUND_SUCCEEDED
                            : prisma_1.PaymentEventType.REFUND_FAILED,
                        source: prisma_1.PaymentEventSource.WEBHOOK,
                        provider: "STRIPE",
                        providerEventId: stripeRefund.id,
                        status: finalStatus,
                        metadata: { refundId: refund.id },
                    });
                    if (succeeded) {
                        await balanceHelper.adjustBalanceOnTx(tx, merchantUserId, balanceField, refundAmount, {
                            hold: false,
                            reason: `REFUND for transaction ${refund.transactionId}`,
                            metadata: { refundId: refund.id },
                        });
                        const txn = await tx.transaction.findUnique({
                            where: { id: refund.transactionId },
                        });
                        if (txn) {
                            const newTotalRefunded = parseFloat(txn.refundedAmount.toString()) + refundAmount;
                            const newStatus = newTotalRefunded >= parseFloat(txn.amount.toString())
                                ? "REFUNDED"
                                : "PARTIALLY_REFUNDED";
                            await tx.transaction.update({
                                where: { id: refund.transactionId },
                                data: {
                                    refundedAmount: { increment: refundAmount },
                                    status: newStatus,
                                },
                            });
                        }
                    }
                });
            });
            logger_1.AuditLogger.audit("payment.refund.finalized", {
                actor: "stripe_webhook",
                actorType: "SYSTEM",
                refundId: refund.id,
                status: finalStatus,
                environment: refund.environment,
            });
            await this.publishRefundCreatedEvent(refund.id, refund.transactionId, refund.merchantId, refundAmount, refund.transaction.currency, refund.reason, refund.environment);
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    async publishRefundCreatedEvent(refundId, transactionId, merchantId, amount, currency, reason, environment) {
        const shouldPublishEvents = system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled();
        if (!shouldPublishEvents)
            return;
        try {
            await this.kafka.publishRefundCreated(refundId, transactionId, merchantId, amount, currency, reason, environment);
            logger_1.Logger.info("Refund created event published", { refundId });
        }
        catch (kafkaError) {
            logger_1.Logger.error("Failed to publish refund event", {
                error: kafkaError.message,
                refundId,
            });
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
                    stripeRefundId: refund.stripeRefundId,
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
                stripeRefundId: refund.stripeRefundId,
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
