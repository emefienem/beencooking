"use strict";
// /** backend/services/payment/src/refund.service.ts */
// import crypto from "crypto";
// import {
//   Environment,
//   PaymentEventSource,
//   PaymentEventType,
//   RefundStatus,
// } from "@shared/generated/prisma";
// import { Decimal } from "@shared/generated/prisma/runtime/library";
// import { ShardRouter } from "@shared/database/shard-router";
// import { RedisClient } from "@shared/database/redis";
// import { KafkaProducer } from "../kafka/producer";
// import { AuditLogger, Logger } from "@shared/logger/logger";
// import { CacheService } from "@shared/database/cache-service";
// import { RefundPaymentInput } from "../types/payment.types";
// import { BalanceHelper } from "@shared/utils/balance.helper";
// import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
// import { StripeService } from "@shared/domain/payments/stripe.service";
// import {
//   RefundGateway,
//   StripeRefundGateway,
//   SimulatedRefundGateway,
// } from "../gateway/refund.gateway";
// import Stripe from "stripe";
// import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RefundService = void 0;
// export class RefundService {
//   private cacheService: CacheService;
//   private readonly liveGateway: RefundGateway;
//   private readonly testGateway: RefundGateway;
//   constructor(
//     private shardRouter: ShardRouter,
//     private redis: RedisClient,
//     private kafka: KafkaProducer,
//     private stripeService: StripeService,
//     private eventService: PaymentEventService,
//   ) {
//     this.cacheService = new CacheService(redis, shardRouter);
//     this.liveGateway = new StripeRefundGateway(this.stripeService);
//     this.testGateway = new SimulatedRefundGateway();
//   }
//   private getBalanceField(
//     environment: Environment,
//   ): "liveBalance" | "testBalance" {
//     return environment === "LIVE" ? "liveBalance" : "testBalance";
//   }
//   private getGateway(environment: Environment) {
//     return environment === "LIVE" ? this.liveGateway : this.testGateway;
//   }
//   // async createRefund(
//   //   input: RefundPaymentInput,
//   //   pathEnvironment: "test" | "live",
//   // ) {
//   //   const { transactionId, amount, reason, notes } = input;
//   //   const lockKey = `refund:create:${transactionId}`;
//   //   const lock = await this.redis.acquireLock(lockKey, 60);
//   //   if (!lock) throw new Error("Refund already in progress");
//   //   try {
//   //     const transaction = await this.shardRouter.executeGlobal(async (db) => {
//   //       return db.transaction.findUnique({
//   //         where: { id: transactionId },
//   //         include: { merchant: true },
//   //       });
//   //     });
//   //     if (!transaction) throw new Error("Transaction not found");
//   //     const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
//   //     if (txnEnv !== pathEnvironment)
//   //       throw new Error(
//   //         `Cannot refund ${
//   //           transaction.environment
//   //         }, transaction in ${pathEnvironment.toUpperCase()} environment`,
//   //       );
//   //     if (
//   //       transaction.status !== "SUCCEEDED" &&
//   //       transaction.status !== "PARTIALLY_REFUNDED"
//   //     ) {
//   //       throw new Error("Can only refund succeeded transactions");
//   //     }
//   //     const merchantUserId = transaction.merchant.userId;
//   //     const balanceField = this.getBalanceField(transaction.environment);
//   //     const refundAmount = amount || parseFloat(transaction.amount.toString());
//   //     const existingRefunds = await this.shardRouter.executeScoped(
//   //       merchantUserId,
//   //       (db) =>
//   //         db.refund.findMany({
//   //           where: {
//   //             transactionId,
//   //             status: { in: ["PENDING", "SUCCEEDED"] },
//   //           },
//   //         }),
//   //     );
//   //     const totalRefunded = existingRefunds.reduce(
//   //       (sum, r) => sum + parseFloat(r.amount.toString()),
//   //       0,
//   //     );
//   //     if (
//   //       totalRefunded + refundAmount >
//   //       parseFloat(transaction.amount.toString())
//   //     )
//   //       throw new Error("Total refunds would exceed transaction amount");
//   //     const internalRefundId = crypto.randomUUID();
//   //     const gateway = this.getGateway(transaction.environment);
//   //     this.eventService
//   //       .record(merchantUserId, {
//   //         transactionId,
//   //         merchantId: transaction.merchantId,
//   //         type: PaymentEventType.PROVIDER_REQUEST,
//   //         source: PaymentEventSource.GATEWAY,
//   //         provider: "STRIPE",
//   //         message: "refund",
//   //         metadata: { amount: refundAmount },
//   //       })
//   //       .catch(() => {});
//   //     const gatewayResult = await gateway.createRefund({
//   //       chargeId: transaction.stripeChargeId ?? "",
//   //       amount: refundAmount,
//   //       currency: transaction.currency,
//   //       internalRefundId,
//   //       reason,
//   //     });
//   //     this.eventService
//   //       .record(merchantUserId, {
//   //         transactionId,
//   //         merchantId: transaction.merchantId,
//   //         type: PaymentEventType.PROVIDER_RESPONSE,
//   //         source: PaymentEventSource.GATEWAY,
//   //         provider: "STRIPE",
//   //         providerRequestId: gatewayResult.gatewayRefundId ?? undefined,
//   //         status: gatewayResult.status,
//   //         message: "refund",
//   //         metadata: { failureReason: gatewayResult.failureReason },
//   //       })
//   //       .catch(() => {});
//   //     if (!gatewayResult.success && gatewayResult.status === "failed") {
//   //       throw new Error(
//   //         gatewayResult.failureReason ||
//   //           "Refund was rejected by the payment gateway",
//   //       );
//   //     }
//   //     const refundStatus: RefundStatus =
//   //       gatewayResult.status === "succeeded" ? "SUCCEEDED" : "PENDING";
//   //     const balanceHelper = new BalanceHelper(this.shardRouter);
//   //     const createdRefund = await this.shardRouter.executeScoped(
//   //       merchantUserId,
//   //       async (db) => {
//   //         return db.$transaction(async (tx) => {
//   //           const txn = await tx.transaction.findUnique({
//   //             where: { id: transactionId },
//   //           });
//   //           if (!txn) throw new Error("Transaction not found");
//   //           if (
//   //             txn.status !== "SUCCEEDED" &&
//   //             txn.status !== "PARTIALLY_REFUNDED"
//   //           ) {
//   //             throw new Error("Can only refund succeeded transactions");
//   //           }
//   //           const refund = await tx.refund.create({
//   //             data: {
//   //               id: internalRefundId,
//   //               transactionId,
//   //               merchantId: txn.merchantId,
//   //               amount: new Decimal(refundAmount),
//   //               environment: txn.environment,
//   //               reason,
//   //               notes,
//   //               status: refundStatus,
//   //               stripeRefundId: gatewayResult.gatewayRefundId || null,
//   //               processedAt: refundStatus === "SUCCEEDED" ? new Date() : null,
//   //             },
//   //           });
//   //           await this.eventService.recordInTx(tx, {
//   //             transactionId,
//   //             paymentIntentId: undefined,
//   //             merchantId: txn.merchantId,
//   //             type: PaymentEventType.REFUND_CREATED,
//   //             source: PaymentEventSource.API,
//   //             status: refundStatus,
//   //             metadata: { refundId: refund.id, amount: refundAmount },
//   //           });
//   //           if (refundStatus === "SUCCEEDED") {
//   //             await balanceHelper.adjustBalanceOnTx(
//   //               tx,
//   //               merchantUserId,
//   //               balanceField,
//   //               refundAmount,
//   //               {
//   //                 hold: false,
//   //                 reason: `REFUND for transaction ${transactionId}`,
//   //                 metadata: { refundId: refund.id },
//   //               },
//   //             );
//   //             await this.eventService.recordInTx(tx, {
//   //               transactionId,
//   //               merchantId: txn.merchantId,
//   //               type: PaymentEventType.REFUND_SUCCEEDED,
//   //               source: PaymentEventSource.SYSTEM,
//   //               metadata: { refundId: refund.id, amount: refundAmount },
//   //             });
//   //             const newTotalRefunded = totalRefunded + refundAmount;
//   //             const newStatus =
//   //               newTotalRefunded >= parseFloat(txn.amount.toString())
//   //                 ? "REFUNDED"
//   //                 : "PARTIALLY_REFUNDED";
//   //             await tx.transaction.update({
//   //               where: { id: transactionId },
//   //               data: {
//   //                 refundedAmount: { increment: refundAmount },
//   //                 status: newStatus,
//   //               },
//   //             });
//   //           }
//   //           return refund;
//   //         });
//   //       },
//   //     );
//   //     AuditLogger.audit("payment.refunded", {
//   //       actor: "merchant",
//   //       actorType: "MERCHANT",
//   //       merchantId: transaction.merchantId,
//   //       refundId: createdRefund.id,
//   //       environment: transaction.environment,
//   //       status: refundStatus,
//   //     });
//   //     if (refundStatus === "SUCCEEDED") {
//   //       await this.publishRefundCreatedEvent(
//   //         createdRefund.id,
//   //         transactionId,
//   //         transaction.merchantId,
//   //         refundAmount,
//   //         transaction.currency,
//   //         reason,
//   //         transaction.environment,
//   //       );
//   //     }
//   //     return {
//   //       refund: createdRefund,
//   //       refundAmount: parseFloat(createdRefund.amount.toString()),
//   //       status: refundStatus,
//   //     };
//   //   } finally {
//   //     await this.redis.releaseLock(lockKey, lock);
//   //   }
//   // }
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
//           } transaction in ${pathEnvironment.toUpperCase()} environment`,
//         );
//       if (
//         transaction.status !== "SUCCEEDED" &&
//         transaction.status !== "PARTIALLY_REFUNDED"
//       ) {
//         throw new Error("Can only refund succeeded transactions");
//       }
//       const merchantUserId = transaction.merchant.userId;
//       const balanceField = this.getBalanceField(transaction.environment);
//       const refundAmount = amount || parseFloat(transaction.amount.toString());
//       const existingRefunds = await this.shardRouter.executeScoped(
//         merchantUserId,
//         (db) =>
//           db.refund.findMany({
//             where: {
//               transactionId,
//               status: { in: ["PENDING", "SUCCEEDED"] },
//             },
//           }),
//       );
//       const totalRefunded = existingRefunds.reduce(
//         (sum, r) => sum + parseFloat(r.amount.toString()),
//         0,
//       );
//       if (
//         totalRefunded + refundAmount >
//         parseFloat(transaction.amount.toString())
//       )
//         throw new Error("Total refunds would exceed transaction amount");
//       const internalRefundId = crypto.randomUUID();
//       const gateway = this.getGateway(transaction.environment);
//       await this.eventService
//         .record(merchantUserId, {
//           transactionId,
//           merchantId: transaction.merchantId,
//           type: PaymentEventType.PROVIDER_REQUEST,
//           source: PaymentEventSource.GATEWAY,
//           provider: "STRIPE",
//           message: "refund",
//           metadata: { amount: refundAmount },
//         })
//         .catch(() => {});
//       const gatewayResult = await gateway.createRefund({
//         chargeId: transaction.stripeChargeId ?? "",
//         amount: refundAmount,
//         currency: transaction.currency,
//         internalRefundId,
//         reason,
//       });
//       await this.eventService
//         .record(merchantUserId, {
//           transactionId,
//           merchantId: transaction.merchantId,
//           type: PaymentEventType.PROVIDER_RESPONSE,
//           source: PaymentEventSource.GATEWAY,
//           provider: "STRIPE",
//           providerRequestId: gatewayResult.gatewayRefundId ?? undefined,
//           status: gatewayResult.status,
//           message: "refund",
//           metadata: { failureReason: gatewayResult.failureReason },
//         })
//         .catch(() => {});
//       if (!gatewayResult.success && gatewayResult.status === "failed") {
//         throw new Error(
//           gatewayResult.failureReason ||
//             "Refund was rejected by the payment gateway",
//         );
//       }
//       const refundStatus: RefundStatus =
//         gatewayResult.status === "succeeded" ? "SUCCEEDED" : "PENDING";
//       const createdRefund = await this.shardRouter.executeScoped(
//         merchantUserId,
//         async (db) => {
//           return db.$transaction(
//             async (tx) => {
//               const txn = await tx.transaction.findUnique({
//                 where: { id: transactionId },
//               });
//               if (!txn) throw new Error("Transaction not found");
//               if (
//                 txn.status !== "SUCCEEDED" &&
//                 txn.status !== "PARTIALLY_REFUNDED"
//               ) {
//                 throw new Error("Can only refund succeeded transactions");
//               }
//               // Create refund record
//               const refund = await tx.refund.create({
//                 data: {
//                   id: internalRefundId,
//                   transactionId,
//                   merchantId: txn.merchantId,
//                   amount: new Decimal(refundAmount),
//                   environment: txn.environment,
//                   reason,
//                   notes,
//                   status: refundStatus,
//                   stripeRefundId: gatewayResult.gatewayRefundId || null,
//                   processedAt: refundStatus === "SUCCEEDED" ? new Date() : null,
//                 },
//               });
//               if (refundStatus === "SUCCEEDED") {
//                 const merchant = await tx.merchant.findUnique({
//                   where: { userId: merchantUserId },
//                 });
//                 if (!merchant) throw new Error("Merchant not found");
//                 const currentBalance = parseFloat(
//                   merchant[balanceField].toString(),
//                 );
//                 if (currentBalance < refundAmount) {
//                   throw new Error("Insufficient balance for refund");
//                 }
//                 const newBalance = currentBalance - refundAmount;
//                 // Update merchant balance
//                 await tx.merchant.update({
//                   where: { id: merchant.id },
//                   data: {
//                     [balanceField]: new Decimal(newBalance),
//                   },
//                 });
//                 // Log balance change
//                 await tx.balanceLog.create({
//                   data: {
//                     merchantId: merchant.id,
//                     amount: new Decimal(-refundAmount),
//                     balanceBefore: new Decimal(currentBalance),
//                     balanceAfter: new Decimal(newBalance),
//                     environment: transaction.environment,
//                     reason: `REFUND for transaction ${transactionId}`,
//                     metadata: { refundId: refund.id },
//                   },
//                 });
//                 const newTotalRefunded = totalRefunded + refundAmount;
//                 const newStatus =
//                   newTotalRefunded >= parseFloat(txn.amount.toString())
//                     ? "REFUNDED"
//                     : "PARTIALLY_REFUNDED";
//                 await tx.transaction.update({
//                   where: { id: transactionId },
//                   data: {
//                     refundedAmount: { increment: refundAmount },
//                     status: newStatus,
//                   },
//                 });
//               }
//               return refund;
//             },
//             {
//               maxWait: 5000,
//               timeout: 15000,
//             },
//           );
//         },
//       );
//       await this.eventService
//         .record(merchantUserId, {
//           transactionId,
//           merchantId: transaction.merchantId,
//           type: PaymentEventType.REFUND_CREATED,
//           source: PaymentEventSource.API,
//           status: refundStatus,
//           metadata: { refundId: createdRefund.id, amount: refundAmount },
//         })
//         .catch(() => {});
//       if (refundStatus === "SUCCEEDED") {
//         await this.eventService
//           .record(merchantUserId, {
//             transactionId,
//             merchantId: transaction.merchantId,
//             type: PaymentEventType.REFUND_SUCCEEDED,
//             source: PaymentEventSource.SYSTEM,
//             metadata: { refundId: createdRefund.id, amount: refundAmount },
//           })
//           .catch(() => {});
//       }
//       AuditLogger.audit("payment.refunded", {
//         actor: "merchant",
//         actorType: "MERCHANT",
//         merchantId: transaction.merchantId,
//         refundId: createdRefund.id,
//         environment: transaction.environment,
//         status: refundStatus,
//       });
//       if (refundStatus === "SUCCEEDED") {
//         await this.publishRefundCreatedEvent(
//           createdRefund.id,
//           transactionId,
//           transaction.merchantId,
//           refundAmount,
//           transaction.currency,
//           reason,
//           transaction.environment,
//         );
//       }
//       return {
//         refund: createdRefund,
//         refundAmount: parseFloat(createdRefund.amount.toString()),
//         status: refundStatus,
//       };
//     } finally {
//       await this.redis.releaseLock(lockKey, lock);
//     }
//   }
//   /**
//    * Called from the Stripe webhook on `refund.updated` — settles a refund
//    * that was left PENDING by createRefund(). Safe to call twice: the
//    * conditional updateMany means a second delivery of the same event is a
//    * no-op.
//    */
//   async finalizeRefund(stripeRefund: Stripe.Refund) {
//     const lockKey = `refund:finalize:${stripeRefund.id}`;
//     const lock = await this.redis.acquireLock(lockKey, 60);
//     if (!lock) {
//       Logger.warn("Refund finalization already in progress, skipping", {
//         stripeRefundId: stripeRefund.id,
//       });
//       return;
//     }
//     try {
//       const refund = await this.shardRouter.executeGlobal((db) =>
//         db.refund.findFirst({
//           where: { stripeRefundId: stripeRefund.id },
//           include: { merchant: true, transaction: true },
//         }),
//       );
//       if (!refund) {
//         Logger.warn("refund.updated webhook referenced unknown refund", {
//           stripeRefundId: stripeRefund.id,
//         });
//         return;
//       }
//       if (refund.status !== "PENDING") {
//         // already finalized — expected on a duplicate webhook delivery
//         return;
//       }
//       const succeeded = stripeRefund.status === "succeeded";
//       const finalStatus: RefundStatus = succeeded ? "SUCCEEDED" : "FAILED";
//       const merchantUserId = refund.merchant.userId;
//       const balanceField = this.getBalanceField(refund.environment);
//       const refundAmount = parseFloat(refund.amount.toString());
//       const balanceHelper = new BalanceHelper(this.shardRouter);
//       await this.shardRouter.executeScoped(merchantUserId, async (db) => {
//         await db.$transaction(async (tx) => {
//           const updated = await tx.refund.updateMany({
//             where: { id: refund.id, status: "PENDING" },
//             data: { status: finalStatus, processedAt: new Date() },
//           });
//           if (updated.count === 0) return; // lost the race — already finalized
//           await this.eventService.recordInTx(tx, {
//             transactionId: refund.transactionId,
//             merchantId: refund.merchantId,
//             type: succeeded
//               ? PaymentEventType.REFUND_SUCCEEDED
//               : PaymentEventType.REFUND_FAILED,
//             source: PaymentEventSource.WEBHOOK,
//             provider: "STRIPE",
//             providerEventId: stripeRefund.id,
//             status: finalStatus,
//             metadata: { refundId: refund.id },
//           });
//           if (succeeded) {
//             await balanceHelper.adjustBalanceOnTx(
//               tx,
//               merchantUserId,
//               balanceField,
//               refundAmount,
//               {
//                 hold: false,
//                 reason: `REFUND for transaction ${refund.transactionId}`,
//                 metadata: { refundId: refund.id },
//               },
//             );
//             const txn = await tx.transaction.findUnique({
//               where: { id: refund.transactionId },
//             });
//             if (txn) {
//               const newTotalRefunded =
//                 parseFloat(txn.refundedAmount.toString()) + refundAmount;
//               const newStatus =
//                 newTotalRefunded >= parseFloat(txn.amount.toString())
//                   ? "REFUNDED"
//                   : "PARTIALLY_REFUNDED";
//               await tx.transaction.update({
//                 where: { id: refund.transactionId },
//                 data: {
//                   refundedAmount: { increment: refundAmount },
//                   status: newStatus,
//                 },
//               });
//             }
//           }
//         });
//       });
//       AuditLogger.audit("payment.refund.finalized", {
//         actor: "stripe_webhook",
//         actorType: "SYSTEM",
//         refundId: refund.id,
//         status: finalStatus,
//         environment: refund.environment,
//       });
//       await this.publishRefundCreatedEvent(
//         refund.id,
//         refund.transactionId,
//         refund.merchantId,
//         refundAmount,
//         refund.transaction.currency,
//         refund.reason,
//         refund.environment,
//       );
//     } finally {
//       await this.redis.releaseLock(lockKey, lock);
//     }
//   }
//   private async publishRefundCreatedEvent(
//     refundId: string,
//     transactionId: string,
//     merchantId: string,
//     amount: number,
//     currency: any,
//     reason: string,
//     environment: Environment,
//   ) {
//     const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
//     if (!shouldPublishEvents) return;
//     try {
//       await this.kafka.publishRefundCreated(
//         refundId,
//         transactionId,
//         merchantId,
//         amount,
//         currency,
//         reason,
//         environment,
//       );
//       Logger.info("Refund created event published", { refundId });
//     } catch (kafkaError: any) {
//       Logger.error("Failed to publish refund event", {
//         error: kafkaError.message,
//         refundId,
//       });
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
//           stripeRefundId: refund.stripeRefundId,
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
//         stripeRefundId: refund.stripeRefundId,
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
/** backend/services/payment/src/refund.service.ts */
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
const cache_service_1 = require("@shared/database/cache-service");
const balance_helper_1 = require("@shared/utils/balance.helper");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
class RefundService {
    constructor(shardRouter, redis, kafka, providerRegistry, eventService) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        this.kafka = kafka;
        this.providerRegistry = providerRegistry;
        this.eventService = eventService;
        this.cacheService = new cache_service_1.CacheService(redis, shardRouter);
    }
    getBalanceField(environment) {
        return environment === "LIVE" ? "liveBalance" : "testBalance";
    }
    /** TEST environment never touches a real provider — same behavior as the
     *  old SimulatedRefundGateway: instant, always successful. */
    simulateTestRefund() {
        return {
            success: true,
            status: "succeeded",
            provider: prisma_1.PaymentProvider.STRIPE, // arbitrary label for TEST rows — no real gateway involved
            providerRefundId: `sim_refund_${crypto_1.default.randomUUID()}`,
        };
    }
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
            // The provider that actually charged this transaction — older rows
            // predate the `provider` column and default to STRIPE, matching
            // their historical stripeChargeId-only shape.
            const chargeProvider = transaction.provider ?? prisma_1.PaymentProvider.STRIPE;
            const providerChargeId = transaction.providerChargeId ?? transaction.stripeChargeId;
            await this.eventService
                .record(merchantUserId, {
                transactionId,
                merchantId: transaction.merchantId,
                type: prisma_1.PaymentEventType.PROVIDER_REQUEST,
                source: prisma_1.PaymentEventSource.GATEWAY,
                provider: chargeProvider,
                message: "refund",
                metadata: { amount: refundAmount },
            })
                .catch(() => { });
            let gatewayResult;
            if (transaction.environment === "TEST") {
                gatewayResult = this.simulateTestRefund();
            }
            else {
                if (!providerChargeId) {
                    throw new Error(`Cannot refund a LIVE transaction with no ${chargeProvider} charge id on record`);
                }
                const gatewayImpl = this.providerRegistry.get(chargeProvider);
                let merchantAdyenAccount;
                if (chargeProvider === prisma_1.PaymentProvider.ADYEN) {
                    merchantAdyenAccount =
                        transaction.merchant.adyenMerchantAccount ?? undefined;
                    if (!merchantAdyenAccount) {
                        throw new Error("Merchant has no Adyen merchant account on file — cannot refund via Adyen");
                    }
                }
                gatewayResult = await gatewayImpl.refund({
                    providerChargeId,
                    amount: refundAmount,
                    currency: transaction.currency,
                    idempotencyKey: internalRefundId,
                    reason,
                    merchantAdyenAccount,
                });
            }
            await this.eventService
                .record(merchantUserId, {
                transactionId,
                merchantId: transaction.merchantId,
                type: prisma_1.PaymentEventType.PROVIDER_RESPONSE,
                source: prisma_1.PaymentEventSource.GATEWAY,
                provider: chargeProvider,
                providerRequestId: gatewayResult.providerRefundId ?? undefined,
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
                            provider: chargeProvider,
                            providerRefundId: gatewayResult.providerRefundId || null,
                            // kept populated for any code still reading this directly
                            stripeRefundId: chargeProvider === prisma_1.PaymentProvider.STRIPE
                                ? gatewayResult.providerRefundId || null
                                : null,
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
                        await tx.merchant.update({
                            where: { id: merchant.id },
                            data: {
                                [balanceField]: new library_1.Decimal(newBalance),
                            },
                        });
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
                provider: chargeProvider,
            });
            if (refundStatus === "SUCCEEDED") {
                await this.publishRefundCreatedEvent(createdRefund.id, transactionId, transaction.merchantId, refundAmount, transaction.currency, reason, transaction.environment);
            }
            return {
                refund: createdRefund,
                refundAmount: parseFloat(createdRefund.amount.toString()),
                status: refundStatus,
                provider: chargeProvider,
            };
        }
        finally {
            await this.redis.releaseLock(lockKey, lock);
        }
    }
    /**
     * Generic finalize — settles a refund left PENDING by createRefund(),
     * regardless of which provider it went through. Called from:
     *  - Stripe webhook on `refund.updated`
     *  - Adyen webhook on a REFUND notification item
     * Both map their provider-specific payload down to (provider,
     * providerRefundId, succeeded) before calling this.
     */
    async finalizeRefund(params) {
        const { provider, providerRefundId, succeeded, providerEventId } = params;
        const lockKey = `refund:finalize:${provider}:${providerRefundId}`;
        const lock = await this.redis.acquireLock(lockKey, 60);
        if (!lock) {
            logger_1.Logger.warn("Refund finalization already in progress, skipping", {
                provider,
                providerRefundId,
            });
            return;
        }
        try {
            const refund = await this.shardRouter.executeGlobal((db) => db.refund.findFirst({
                where: { provider, providerRefundId },
                include: { merchant: true, transaction: true },
            }));
            if (!refund) {
                logger_1.Logger.warn("Refund webhook referenced unknown refund", {
                    provider,
                    providerRefundId,
                });
                return;
            }
            if (refund.status !== "PENDING") {
                // already finalized — expected on a duplicate webhook delivery
                return;
            }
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
                        provider,
                        providerEventId,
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
                actor: `${provider.toLowerCase()}_webhook`,
                actorType: "SYSTEM",
                refundId: refund.id,
                status: finalStatus,
                environment: refund.environment,
                provider,
            });
            if (succeeded) {
                await this.publishRefundCreatedEvent(refund.id, refund.transactionId, refund.merchantId, refundAmount, refund.transaction.currency, refund.reason, refund.environment);
            }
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
                    provider: refund.provider,
                    providerRefundId: refund.providerRefundId,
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
                provider: refund.provider,
                providerRefundId: refund.providerRefundId,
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
    async reconcileStuckRefunds(olderThanMinutes = 30) {
        const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);
        let reconciled = 0;
        let stillPending = 0;
        let adyenUnresolvable = 0;
        const stuck = await this.shardRouter.executeGlobal((db) => db.refund.findMany({
            where: { status: "PENDING", createdAt: { lt: cutoff } },
            include: {
                merchant: { select: { userId: true, adyenMerchantAccount: true } },
            },
            take: 100,
        }));
        if (!stuck)
            throw new Error("No Stucked refundss");
        for (const refund of stuck) {
            const lockKey = `refund:reconcile:${refund.id}`;
            const lock = await this.redis.acquireLock(lockKey, 30);
            if (!lock)
                continue;
            try {
                if (!refund.provider || !refund.providerRefundId) {
                    stillPending++;
                    continue;
                }
                if (refund.provider === prisma_1.PaymentProvider.ADYEN) {
                    // Cannot poll — just surface it loudly so ops knows to check
                    // Adyen's Customer Area / Reporting API manually.
                    logger_1.AuditLogger.audit("refund.reconciliation.adyen_unresolvable", {
                        actor: "system",
                        actorType: "SYSTEM",
                        resource: "refund",
                        resourceId: refund.id,
                        metadata: {
                            note: "Adyen refund pending beyond threshold — no automated status lookup available; check Adyen Customer Area manually.",
                            providerRefundId: refund.providerRefundId,
                            pendingSinceMinutes: Math.round((Date.now() - refund.createdAt.getTime()) / 60000),
                        },
                    });
                    adyenUnresolvable++;
                    continue;
                }
                const gateway = this.providerRegistry.get(refund.provider);
                const status = await gateway.retrieveRefund({
                    providerRefundId: refund.providerRefundId,
                    merchantAdyenAccount: refund.merchant.adyenMerchantAccount ?? undefined,
                });
                if (status.status === "succeeded" || status.status === "failed") {
                    await this.finalizeRefund({
                        provider: refund.provider,
                        providerRefundId: refund.providerRefundId,
                        succeeded: status.status === "succeeded",
                        providerEventId: `reconcile:${refund.id}:${Date.now()}`,
                    });
                    reconciled++;
                }
                else {
                    stillPending++;
                }
            }
            catch (err) {
                logger_1.Logger.error("Refund reconciliation failed for one refund", {
                    refundId: refund.id,
                    error: err.message,
                });
                stillPending++;
            }
            finally {
                await this.redis.releaseLock(lockKey, lock);
            }
        }
        return { reconciled, stillPending, adyenUnresolvable };
    }
}
exports.RefundService = RefundService;
