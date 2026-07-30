// import {
//   DisputeStatus,
//   Environment,
//   TransactionStatus,
// } from "@shared/generated/prisma";
// import { Decimal } from "@shared/generated/prisma/runtime/library";
// import { ShardRouter } from "@shared/database/shard-router";
// import { RedisClient } from "@shared/database/redis";
// import { KafkaProducer } from "../kafka/producer";
// import { AuditLogger, Logger } from "@shared/logger/logger";
// // import { WebhookService } from "@shared/domain/webhook/webhook.service";
// import { CacheService } from "@shared/database/cache-service";
// import { CreateDisputeInput } from "../types/payment.types";
// import { BalanceHelper } from "../utils/balanceHelper";
// import { SystemFlagGuard } from "@shared/guard/system.flag.guard";

// export class DisputeService {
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

//   // ==================== DISPUTES ====================
//   async createDispute(
//     input: CreateDisputeInput,
//     pathEnvironment: "test" | "live",
//   ) {
//     const { transactionId, amount, reason } = input;

//     const lockKey = `dispute:create:${transactionId}`;
//     const lock = await this.redis.acquireLock(lockKey, 60);
//     if (!lock) throw new Error("Dispute already in progress");

//     try {
//       const transaction = await this.shardRouter.executeGlobal(async (db) => {
//         return db.transaction.findUnique({
//           where: { id: transactionId },
//           include: { merchant: true, dispute: true },
//         });
//       });

//       if (!transaction) throw new Error("Transaction not found");

//       const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
//       if (txnEnv !== pathEnvironment)
//         throw new Error(
//           `Cannot dispute ${
//             transaction.environment
//           }, transaction in ${pathEnvironment.toUpperCase()} environment`,
//         );

//       if (transaction.status !== TransactionStatus.SUCCEEDED)
//         throw new Error("Can only dispute succeeded transactions");
//       if (transaction.dispute && transaction.dispute.length > 0)
//         throw new Error("Transaction already has an active dispute");

//       const merchantUserId = transaction.merchant.userId;
//       const environment = transaction.environment;
//       const disputeAmount = amount || parseFloat(transaction.amount.toString());
//       const balanceField = this.getBalanceField(environment);

//       const balanceHelper = new BalanceHelper(this.shardRouter);

//       const dispute = await this.shardRouter.executeScoped(
//         merchantUserId,
//         async (db) => {
//           return db.$transaction(async (tx) => {
//             const newDispute = await tx.dispute.create({
//               data: {
//                 transactionId,
//                 merchantId: transaction.merchantId,
//                 amount: new Decimal(disputeAmount),
//                 environment,
//                 reason,
//                 status: DisputeStatus.OPEN,
//               },
//             });
//             await tx.transaction.update({
//               where: { id: transactionId },
//               data: {
//                 status: TransactionStatus.DISPUTE_OPEN,
//               },
//             });

//             await balanceHelper.adjustBalanceOnTx(
//               tx,
//               merchantUserId,
//               balanceField,
//               disputeAmount,
//               {
//                 hold: true,
//                 reason: "DISPUTE_HOLD",
//                 metadata: { disputeId: newDispute.id },
//               },
//             );

//             return newDispute;
//           });
//         },
//       );

//       AuditLogger.audit("disputed.created", {
//         actor: "customer",
//         actorType: "CUSTOMER",
//         disputeId: dispute.id,
//         merchantId: transaction.merchantId,
//         environment: dispute.environment,
//       });

//       // 🔥 PUBLISH DISPUTE EVENT
//       const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
//       if (shouldPublishEvents) {
//         try {
//           await this.kafka.publishDisputeCreated(
//             dispute.id,
//             transactionId,
//             transaction.merchantId,
//             disputeAmount,
//             transaction.currency,
//             reason,
//             dispute.environment,
//           );
//           Logger.info("Dispute created event published", {
//             disputeId: dispute.id,
//           });
//         } catch (kafkaError: any) {
//           Logger.error("Failed to publish dispute event", {
//             error: kafkaError.message,
//             disputeId: dispute.id,
//           });
//         }
//       }

//       return {
//         data: dispute,
//         message: "Dispute created and funds held successfully",
//       };
//     } finally {
//       await this.redis.releaseLock(lockKey, lock);
//     }
//   }

//   async resolveDispute(
//     disputeId: string,
//     outcome: "MERCHANT_WON" | "CUSTOMER_WON",
//     pathEnvironment: "test" | "live",
//   ) {
//     const lockKey = `dispute:resolve:${disputeId}`;
//     const lock = await this.redis.acquireLock(lockKey, 60);
//     if (!lock) throw new Error("Dispute resolution in progress");

//     try {
//       const dispute = await this.shardRouter.executeGlobal(async (db) => {
//         return db.dispute.findUnique({
//           where: { id: disputeId },
//           include: { merchant: true, transaction: true },
//         });
//       });

//       if (!dispute) throw new Error("Dispute not found");

//       const disputeEnv = dispute.environment === "LIVE" ? "live" : "test";
//       if (disputeEnv !== pathEnvironment)
//         throw new Error(
//           `Cannot dispute ${
//             dispute.environment
//           }, transaction in ${pathEnvironment.toUpperCase()} environment`,
//         );
//       if (dispute.status !== DisputeStatus.OPEN)
//         throw new Error("Dispute already resolved");

//       const merchantUserId = dispute.merchant.userId;
//       const balanceField = this.getBalanceField(dispute.environment);
//       const balanceHelper = new BalanceHelper(this.shardRouter);

//       const resolvedDispute = await this.shardRouter.executeScoped(
//         merchantUserId,
//         async (db) => {
//           return db.$transaction(async (tx) => {
//             const updatedDispute = await tx.dispute.update({
//               where: { id: disputeId },
//               data: { status: outcome, resolvedAt: new Date() },
//             });

//             const txnId = dispute.transactionId;
//             if (outcome === "CUSTOMER_WON") {
//               await balanceHelper.adjustBalanceOnTx(
//                 tx,
//                 merchantUserId,
//                 balanceField,
//                 parseFloat(dispute.amount.toString()),
//                 {
//                   hold: false,
//                   reason: "DISPUTE_RELEASE",
//                   metadata: { disputeId: disputeId },
//                 },
//               );
//               await tx.transaction.update({
//                 where: { id: txnId },
//                 data: { status: TransactionStatus.CHARGEBACK },
//               });
//             } else if (outcome === "MERCHANT_WON") {
//               await tx.transaction.update({
//                 where: { id: txnId },
//                 data: { status: TransactionStatus.SUCCEEDED },
//               });
//             }

//             return updatedDispute;
//           });
//         },
//       );

//       AuditLogger.audit("dispute.resolved", {
//         actor: "admin",
//         actorType: "ADMIN",
//         disputeId: resolvedDispute.id,
//         outcome,
//         environment: resolvedDispute.environment,
//       });

//       // PUBLISH DISPUTE RESOLVED EVENT
//       const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
//       if (shouldPublishEvents) {
//         try {
//           await this.kafka.publishDisputeResolved(
//             disputeId,
//             dispute.transactionId,
//             dispute.merchantId,
//             outcome,
//             dispute.environment,
//           );
//           Logger.info("Dispute resolved event published", {
//             disputeId,
//             outcome,
//           });
//         } catch (kafkaError: any) {
//           Logger.error("Failed to publish dispute resolved event", {
//             error: kafkaError.message,
//             disputeId,
//           });
//         }
//       }

//       return {
//         data: resolvedDispute,
//         message: `Dispute resolved as ${outcome}`,
//       };
//     } finally {
//       await this.redis.releaseLock(lockKey, lock);
//     }
//   }
//   async getDisputes(
//     merchantId: string,
//     pathEnvironment: "test" | "live",
//     status?: "OPEN" | "MERCHANT_WON" | "CUSTOMER_WON",
//   ) {
//     const env = pathEnvironment === "live" ? "LIVE" : "TEST";

//     const disputes = await this.shardRouter.executeGlobal(async (db) => {
//       return db.dispute.findMany({
//         where: {
//           merchantId,
//           environment: env,
//           ...(status ? { status } : {}),
//         },
//         include: {
//           merchant: true,
//           transaction: true,
//         },
//         orderBy: { createdAt: "desc" },
//       });
//     });

//     return disputes;
//   }
// }

import Stripe from "stripe";
import {
  DisputeStatus,
  Environment,
  TransactionStatus,
} from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { AuditLogger, Logger } from "@shared/logger/logger";
import { CacheService } from "@shared/database/cache-service";
import { CreateDisputeInput } from "../types/payment.types";
import { BalanceHelper } from "../utils/balanceHelper";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";

export class DisputeService {
  private cacheService: CacheService;

  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
    private kafka: KafkaProducer,
  ) {
    this.cacheService = new CacheService(redis, shardRouter);
  }

  private getBalanceField(
    environment: Environment,
  ): "liveBalance" | "testBalance" {
    return environment === "LIVE" ? "liveBalance" : "testBalance";
  }

  // ==================== DISPUTES: CREATE ====================

  /**
   * HTTP-triggered creation. In LIVE, disputes are opened by the customer's
   * bank via Stripe, not by the merchant hitting an endpoint — so this stays
   * TEST-only. See createDisputeFromStripeEvent for the LIVE equivalent.
   */
  async createDispute(
    input: CreateDisputeInput,
    pathEnvironment: "test" | "live",
  ) {
    if (pathEnvironment === "live") {
      throw new Error(
        "Disputes cannot be created directly in LIVE mode — they are opened automatically from Stripe dispute events",
      );
    }

    return this.createDisputeInternal(
      input.transactionId,
      input.amount,
      input.reason,
      {
        environment: "TEST",
        actor: "customer",
        actorType: "CUSTOMER",
      },
    );
  }

  /** Called from the Stripe webhook on `charge.dispute.created`. */
  async createDisputeFromStripeEvent(stripeDispute: Stripe.Dispute) {
    const chargeId =
      typeof stripeDispute.charge === "string"
        ? stripeDispute.charge
        : stripeDispute.charge.id;

    const transaction = await this.shardRouter.executeGlobal((db) =>
      db.transaction.findFirst({
        where: { stripeChargeId: chargeId },
        include: { dispute: true },
      }),
    );

    if (!transaction) {
      Logger.error("charge.dispute.created referenced unknown charge", {
        chargeId,
        stripeDisputeId: stripeDispute.id,
      });
      return;
    }

    if (transaction.dispute && transaction.dispute.length > 0) {
      // expected on webhook redelivery — createDisputeInternal's own check
      // would also catch this, but bail early to avoid the log noise.
      Logger.info("Dispute already exists for this transaction, skipping", {
        transactionId: transaction.id,
        stripeDisputeId: stripeDispute.id,
      });
      return;
    }

    return this.createDisputeInternal(
      transaction.id,
      stripeDispute.amount / 100, // Stripe sends minor units
      stripeDispute.reason,
      {
        environment: "LIVE",
        actor: "stripe_webhook",
        actorType: "SYSTEM",
        stripeDisputeId: stripeDispute.id,
      },
    );
  }

  private async createDisputeInternal(
    transactionId: string,
    amount: number | undefined,
    reason: string,
    source: {
      environment: Environment;
      actor: string;
      actorType: string;
      stripeDisputeId?: string;
    },
  ) {
    const lockKey = `dispute:create:${transactionId}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    if (!lock) throw new Error("Dispute already in progress");

    try {
      const transaction = await this.shardRouter.executeGlobal(async (db) => {
        return db.transaction.findUnique({
          where: { id: transactionId },
          include: { merchant: true, dispute: true },
        });
      });

      if (!transaction) throw new Error("Transaction not found");

      if (transaction.environment !== source.environment) {
        throw new Error(
          `Cannot dispute ${transaction.environment} transaction from a ${source.environment} source`,
        );
      }

      if (transaction.status !== TransactionStatus.SUCCEEDED)
        throw new Error("Can only dispute succeeded transactions");
      if (transaction.dispute && transaction.dispute.length > 0)
        throw new Error("Transaction already has an active dispute");

      const merchantUserId = transaction.merchant.userId;
      const environment = transaction.environment;
      const disputeAmount = amount || parseFloat(transaction.amount.toString());
      const balanceField = this.getBalanceField(environment);

      const balanceHelper = new BalanceHelper(this.shardRouter);

      const dispute = await this.shardRouter.executeScoped(
        merchantUserId,
        async (db) => {
          return db.$transaction(async (tx) => {
            const newDispute = await tx.dispute.create({
              data: {
                transactionId,
                merchantId: transaction.merchantId,
                amount: new Decimal(disputeAmount),
                environment,
                reason,
                status: DisputeStatus.OPEN,
                stripeDisputeId: source.stripeDisputeId ?? null,
              },
            });
            await tx.transaction.update({
              where: { id: transactionId },
              data: {
                status: TransactionStatus.DISPUTE_OPEN,
              },
            });

            await balanceHelper.adjustBalanceOnTx(
              tx,
              merchantUserId,
              balanceField,
              disputeAmount,
              {
                hold: true,
                reason: "DISPUTE_HOLD",
                metadata: { disputeId: newDispute.id },
              },
            );

            return newDispute;
          });
        },
      );

      AuditLogger.audit("disputed.created", {
        actor: source.actor,
        actorType: source.actorType,
        disputeId: dispute.id,
        merchantId: transaction.merchantId,
        environment: dispute.environment,
      });

      const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
      if (shouldPublishEvents) {
        try {
          await this.kafka.publishDisputeCreated(
            dispute.id,
            transactionId,
            transaction.merchantId,
            disputeAmount,
            transaction.currency,
            reason,
            dispute.environment,
          );
          Logger.info("Dispute created event published", {
            disputeId: dispute.id,
          });
        } catch (kafkaError: any) {
          Logger.error("Failed to publish dispute event", {
            error: kafkaError.message,
            disputeId: dispute.id,
          });
        }
      }

      return {
        data: dispute,
        message: "Dispute created and funds held successfully",
      };
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  // ==================== DISPUTES: RESOLVE ====================

  /** HTTP-triggered resolution (TEST — an admin/merchant decides the outcome). */
  async resolveDispute(
    disputeId: string,
    outcome: "MERCHANT_WON" | "CUSTOMER_WON",
    pathEnvironment: "test" | "live",
  ) {
    const result = await this.resolveDisputeInternal(
      { disputeId },
      outcome,
      "admin",
      "ADMIN",
    );

    if (
      result.data.environment !== (pathEnvironment === "live" ? "LIVE" : "TEST")
    ) {
      throw new Error(
        `Environment mismatch: dispute is ${result.data.environment}, request is ${pathEnvironment.toUpperCase()}`,
      );
    }

    return result;
  }

  /** Called from the Stripe webhook on `charge.dispute.closed`. */
  async resolveDisputeFromStripeEvent(stripeDispute: Stripe.Dispute) {
    const outcome = this.mapStripeDisputeOutcome(stripeDispute.status);
    if (!outcome) {
      // e.g. "warning_needs_response", "under_review" — not a terminal state yet
      Logger.info(
        "Stripe dispute updated with a non-terminal status, ignoring",
        {
          stripeDisputeId: stripeDispute.id,
          status: stripeDispute.status,
        },
      );
      return;
    }

    return this.resolveDisputeInternal(
      { stripeDisputeId: stripeDispute.id },
      outcome,
      "stripe_webhook",
      "SYSTEM",
    );
  }

  private mapStripeDisputeOutcome(
    status: Stripe.Dispute.Status,
  ): "MERCHANT_WON" | "CUSTOMER_WON" | undefined {
    if (status === "won") return "MERCHANT_WON";
    if (status === "lost") return "CUSTOMER_WON";
    return undefined;
  }

  private async resolveDisputeInternal(
    lookup: { disputeId?: string; stripeDisputeId?: string },
    outcome: "MERCHANT_WON" | "CUSTOMER_WON",
    actor: string,
    actorType: string,
  ) {
    const dispute = await this.shardRouter.executeGlobal((db) =>
      db.dispute.findFirst({
        where: lookup.disputeId
          ? { id: lookup.disputeId }
          : { stripeDisputeId: lookup.stripeDisputeId },
        include: { merchant: true, transaction: true },
      }),
    );

    if (!dispute) throw new Error("Dispute not found");

    const lockKey = `dispute:resolve:${dispute.id}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    if (!lock) throw new Error("Dispute resolution in progress");

    try {
      if (dispute.status !== DisputeStatus.OPEN) {
        // idempotent — Stripe redelivers webhooks, and a duplicate resolve
        // call shouldn't double-release/double-charge the balance.
        return {
          data: dispute,
          message: "Dispute already resolved",
          alreadyResolved: true as const,
        };
      }

      const merchantUserId = dispute.merchant.userId;
      const balanceField = this.getBalanceField(dispute.environment);
      const balanceHelper = new BalanceHelper(this.shardRouter);

      const resolvedDispute = await this.shardRouter.executeScoped(
        merchantUserId,
        async (db) => {
          return db.$transaction(async (tx) => {
            const updatedDispute = await tx.dispute.update({
              where: { id: dispute.id },
              data: { status: outcome, resolvedAt: new Date() },
            });

            const txnId = dispute.transactionId;
            if (outcome === "CUSTOMER_WON") {
              await balanceHelper.adjustBalanceOnTx(
                tx,
                merchantUserId,
                balanceField,
                parseFloat(dispute.amount.toString()),
                {
                  hold: false,
                  reason: "DISPUTE_RELEASE",
                  metadata: { disputeId: dispute.id },
                },
              );
              await tx.transaction.update({
                where: { id: txnId },
                data: { status: TransactionStatus.CHARGEBACK },
              });
            } else if (outcome === "MERCHANT_WON") {
              await tx.transaction.update({
                where: { id: txnId },
                data: { status: TransactionStatus.SUCCEEDED },
              });
            }

            return updatedDispute;
          });
        },
      );

      AuditLogger.audit("dispute.resolved", {
        actor,
        actorType,
        disputeId: resolvedDispute.id,
        outcome,
        environment: resolvedDispute.environment,
      });

      const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
      if (shouldPublishEvents) {
        try {
          await this.kafka.publishDisputeResolved(
            dispute.id,
            dispute.transactionId,
            dispute.merchantId,
            outcome,
            dispute.environment,
          );
          Logger.info("Dispute resolved event published", {
            disputeId: dispute.id,
            outcome,
          });
        } catch (kafkaError: any) {
          Logger.error("Failed to publish dispute resolved event", {
            error: kafkaError.message,
            disputeId: dispute.id,
          });
        }
      }

      return {
        data: resolvedDispute,
        message: `Dispute resolved as ${outcome}`,
        alreadyResolved: false as const,
      };
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  async getDisputes(
    merchantId: string,
    pathEnvironment: "test" | "live",
    status?: "OPEN" | "MERCHANT_WON" | "CUSTOMER_WON",
  ) {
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
