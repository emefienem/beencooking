"use strict";
// import { Environment } from "@shared/generated/prisma";
// import { Decimal } from "@shared/generated/prisma/runtime/library";
// import { ShardRouter } from "@shared/database/shard-router";
// import { RedisClient } from "@shared/database/redis";
// import { KafkaProducer } from "../kafka/producer";
// import { AuditLogger, Logger } from "@shared/logger/logger";
// // import { WebhookService } from "@shared/domain/webhook/webhook.service";
// import { CacheService } from "@shared/database/cache-service";
// import { RefundPaymentInput } from "../types/payment.types";
// import { BalanceHelper } from "../utils/balanceHelper";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RefundService = void 0;
// import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
// export class RefundService {
//   private cacheService: CacheService;
//   constructor(
//     private shardRouter: ShardRouter,
//     private redis: RedisClient,
//     private kafka: KafkaProducer,
//   ) {
//     this.cacheService = new CacheService(redis, shardRouter);
//   }
//   /** get balance for specific environment */
//   private getBalanceField(
//     environment: Environment,
//   ): "liveBalance" | "testBalance" {
//     return environment === "LIVE" ? "liveBalance" : "testBalance";
//   }
//   // ==================== REFUNDS ====================
//   async createRefund(
//     input: RefundPaymentInput,
//     pathEnvironment: "test" | "live",
//   ) {
//     const { transactionId, amount, reason, notes } = input;
//     const lockKey = `refund:create:${transactionId}`;
//     const lock = await this.redis.acquireLock(lockKey, 60);
//     if (!lock) throw new Error("Refund already in progress");
//     try {
//       const transaction = await this.shardRouter.executeGlobal(async (db) => {
//         return db.transaction.findUnique({
//           where: { id: transactionId },
//           include: { merchant: true },
//         });
//       });
//       if (!transaction) throw new Error("Transaction not found");
//       const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
//       if (txnEnv !== pathEnvironment)
//         throw new Error(
//           `Cannot refund ${
//             transaction.environment
//           }, transaction in ${pathEnvironment.toUpperCase()} environment`,
//         );
//       const merchantUserId = transaction.merchant.userId;
//       const balanceField = this.getBalanceField(transaction.environment);
//       const refundAmount = amount || parseFloat(transaction.amount.toString());
//       const balanceHelper = new BalanceHelper(this.shardRouter);
//       const createdRefund = await this.shardRouter.executeScoped(
//         merchantUserId,
//         async (db) => {
//           return db.$transaction(async (tx) => {
//             const txn = await tx.transaction.findUnique({
//               where: { id: transactionId },
//               include: { merchant: true },
//             });
//             if (!txn) throw new Error("Transaction not found");
//             if (txn.status !== "SUCCEEDED")
//               throw new Error("Can only refund succeeded transactions");
//             const existingRefunds = await tx.refund.findMany({
//               where: {
//                 transactionId,
//                 status: { in: ["PENDING", "SUCCEEDED"] },
//               },
//             });
//             const totalRefunded = existingRefunds.reduce(
//               (sum, r) => sum + parseFloat(r.amount.toString()),
//               0,
//             );
//             if (
//               totalRefunded + refundAmount >
//               parseFloat(txn.amount.toString())
//             )
//               throw new Error("Total refunds would exceed transaction amount");
//             const createdRefund = await tx.refund.create({
//               data: {
//                 transactionId,
//                 merchantId: txn.merchantId,
//                 amount: new Decimal(refundAmount),
//                 environment: txn.environment,
//                 reason,
//                 notes,
//                 status: "PENDING",
//               },
//             });
//             await balanceHelper.adjustBalanceOnTx(
//               tx,
//               merchantUserId,
//               balanceField,
//               refundAmount,
//               {
//                 hold: false,
//                 reason: `REFUND for transaction ${transactionId}`,
//                 metadata: { refundId: createdRefund.id },
//               },
//             );
//             await tx.refund.update({
//               where: { id: createdRefund.id },
//               data: { status: "SUCCEEDED", processedAt: new Date() },
//             });
//             return createdRefund;
//           });
//         },
//       );
//       const db = this.shardRouter.getClient(merchantUserId);
//       const updatedTransaction = await db.transaction.findUnique({
//         where: { id: transactionId },
//         select: { amount: true, refundedAmount: true },
//       });
//       if (updatedTransaction) {
//         const totalAmount = parseFloat(updatedTransaction.amount.toString());
//         const totalRefunded =
//           parseFloat(updatedTransaction.refundedAmount.toString()) +
//           refundAmount;
//         const status =
//           totalRefunded >= totalAmount
//             ? "REFUNDED"
//             : totalRefunded > 0
//               ? "PARTIALLY_REFUNDED"
//               : "SUCCEEDED";
//         await db.transaction.update({
//           where: { id: transactionId },
//           data: { refundedAmount: { increment: refundAmount }, status },
//         });
//       }
//       AuditLogger.audit("payment.refunded", {
//         actor: "merchant",
//         actorType: "MERCHANT",
//         merchantId: transaction.merchantId,
//         refundId: createdRefund.id,
//         environment: transaction.environment,
//       });
//       // 🔥 PUBLISH REFUND EVENT
//       const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
//       if (shouldPublishEvents) {
//         try {
//           await this.kafka.publishRefundCreated(
//             createdRefund.id,
//             transactionId,
//             transaction.merchantId,
//             refundAmount,
//             transaction.currency,
//             reason,
//             transaction.environment,
//           );
//           Logger.info("Refund created event published", {
//             refundId: createdRefund.id,
//           });
//         } catch (kafkaError: any) {
//           Logger.error("Failed to publish refund event", {
//             error: kafkaError.message,
//             refundId: createdRefund.id,
//           });
//         }
//       }
//       return {
//         refund: createdRefund,
//         refundAmount: parseFloat(createdRefund.amount.toString()),
//       };
//     } finally {
//       await this.redis.releaseLock(lockKey, lock);
//     }
//   }
//   async getRefunds(
//     merchantId: string,
//     userId: string,
//     pathEnvironment: "test" | "live",
//     filters?: {
//       status?: string;
//       transactionId?: string;
//       startDate?: string;
//       endDate?: string;
//       limit?: number;
//       offset?: number;
//     },
//   ) {
//     const environment = pathEnvironment === "live" ? "LIVE" : "TEST";
//     const limit = filters?.limit || 50;
//     const offset = filters?.offset || 0;
//     return this.shardRouter.executeScoped(userId, async (db) => {
//       const where: any = {
//         merchantId,
//         environment,
//       };
//       if (filters?.status) {
//         where.status = filters.status;
//       }
//       if (filters?.transactionId) {
//         where.transactionId = filters.transactionId;
//       }
//       if (filters?.startDate || filters?.endDate) {
//         where.createdAt = {};
//         if (filters.startDate) {
//           where.createdAt.gte = new Date(filters.startDate);
//         }
//         if (filters.endDate) {
//           where.createdAt.lte = new Date(filters.endDate);
//         }
//       }
//       const [refunds, total] = await Promise.all([
//         db.refund.findMany({
//           where,
//           include: {
//             transaction: {
//               select: {
//                 id: true,
//                 amount: true,
//                 currency: true,
//                 status: true,
//               },
//             },
//           },
//           orderBy: { createdAt: "desc" },
//           take: limit,
//           skip: offset,
//         }),
//         db.refund.count({ where }),
//       ]);
//       return {
//         refunds: refunds.map((refund) => ({
//           id: refund.id,
//           transactionId: refund.transactionId,
//           amount: parseFloat(refund.amount.toString()),
//           currency: refund.transaction.currency,
//           status: refund.status,
//           reason: refund.reason,
//           notes: refund.notes,
//           environment: refund.environment,
//           createdAt: refund.createdAt,
//           processedAt: refund.processedAt,
//           transaction: {
//             id: refund.transaction.id,
//             amount: parseFloat(refund.transaction.amount.toString()),
//             status: refund.transaction.status,
//           },
//         })),
//         total,
//         limit,
//         offset,
//       };
//     });
//   }
//   async getRefundById(
//     refundId: string,
//     merchantId: string,
//     userId: string,
//     pathEnvironment: "test" | "live",
//   ) {
//     const environment = pathEnvironment === "live" ? "LIVE" : "TEST";
//     return this.shardRouter.executeScoped(userId, async (db) => {
//       const refund = await db.refund.findFirst({
//         where: {
//           id: refundId,
//           merchantId,
//           environment,
//         },
//         include: {
//           transaction: {
//             select: {
//               id: true,
//               amount: true,
//               currency: true,
//               status: true,
//               paymentMethod: true,
//               createdAt: true,
//             },
//           },
//         },
//       });
//       if (!refund) throw new Error("Refund not found");
//       return {
//         id: refund.id,
//         transactionId: refund.transactionId,
//         amount: parseFloat(refund.amount.toString()),
//         currency: refund.transaction.currency,
//         status: refund.status,
//         reason: refund.reason,
//         notes: refund.notes,
//         environment: refund.environment,
//         createdAt: refund.createdAt,
//         processedAt: refund.processedAt,
//         transaction: {
//           id: refund.transaction.id,
//           amount: parseFloat(refund.transaction.amount.toString()),
//           status: refund.transaction.status,
//           paymentMethod: refund.transaction.paymentMethod,
//           createdAt: refund.transaction.createdAt,
//         },
//       };
//     });
//   }
// }
const crypto_1 = __importDefault(require("crypto"));
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
const cache_service_1 = require("@shared/database/cache-service");
const balanceHelper_1 = require("../utils/balanceHelper");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const refund_gateway_1 = require("../gateway/refund.gateway");
class RefundService {
    constructor(shardRouter, redis, kafka, stripeService) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.kafka = kafka;
        this.stripeService = stripeService;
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
            if (transaction.status !== "SUCCEEDED" &&
                transaction.status !== "PARTIALLY_REFUNDED") {
                throw new Error("Can only refund succeeded transactions");
            }
            const merchantUserId = transaction.merchant.userId;
            const balanceField = this.getBalanceField(transaction.environment);
            const refundAmount = amount || parseFloat(transaction.amount.toString());
            // Pre-flight check against cumulative refunds BEFORE calling the
            // gateway — no point asking Stripe to move money we'd reject locally.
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
            // ---- Stripe moves the money first in LIVE. Only if it accepts do we
            // write to our own database. In TEST this is an immediate no-op success. ----
            const internalRefundId = crypto_1.default.randomUUID();
            const gateway = this.getGateway(transaction.environment);
            const gatewayResult = await gateway.createRefund({
                chargeId: transaction.stripeChargeId ?? "",
                amount: refundAmount,
                currency: transaction.currency,
                internalRefundId,
                reason,
            });
            if (!gatewayResult.success && gatewayResult.status === "failed") {
                throw new Error(gatewayResult.failureReason ||
                    "Refund was rejected by the payment gateway");
            }
            // A "pending" gateway result (uncommon for card refunds, more likely
            // for other rails) gets a PENDING row with no balance movement yet —
            // finalizeRefund() settles it once the `refund.updated` webhook arrives.
            const refundStatus = gatewayResult.status === "succeeded" ? "SUCCEEDED" : "PENDING";
            const balanceHelper = new balanceHelper_1.BalanceHelper(this.shardRouter);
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
                        await balanceHelper.adjustBalanceOnTx(tx, merchantUserId, balanceField, refundAmount, {
                            hold: false,
                            reason: `REFUND for transaction ${transactionId}`,
                            metadata: { refundId: refund.id },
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
                });
            });
            logger_1.AuditLogger.audit("payment.refunded", {
                actor: "merchant",
                actorType: "MERCHANT",
                merchantId: transaction.merchantId,
                refundId: createdRefund.id,
                environment: transaction.environment,
                status: refundStatus,
            });
            // Only publish now if we already know the outcome. A PENDING refund
            // publishes once finalizeRefund() confirms it via webhook.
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
            const balanceHelper = new balanceHelper_1.BalanceHelper(this.shardRouter);
            await this.shardRouter.executeScoped(merchantUserId, async (db) => {
                await db.$transaction(async (tx) => {
                    const updated = await tx.refund.updateMany({
                        where: { id: refund.id, status: "PENDING" },
                        data: { status: finalStatus, processedAt: new Date() },
                    });
                    if (updated.count === 0)
                        return; // lost the race — already finalized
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
