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
// import { WebhookService } from "@shared/domain/webhook/webhook.service";
import { CacheService } from "../cache/cache.service";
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

  /** get balance for specific environment */
  private getBalanceField(
    environment: Environment,
  ): "liveBalance" | "testBalance" {
    return environment === "LIVE" ? "liveBalance" : "testBalance";
  }

  // ==================== DISPUTES ====================
  async createDispute(
    input: CreateDisputeInput,
    pathEnvironment: "test" | "live",
  ) {
    const { transactionId, amount, reason } = input;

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

      const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
      if (txnEnv !== pathEnvironment)
        throw new Error(
          `Cannot dispute ${
            transaction.environment
          }, transaction in ${pathEnvironment.toUpperCase()} environment`,
        );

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
        actor: "customer",
        actorType: "CUSTOMER",
        disputeId: dispute.id,
        merchantId: transaction.merchantId,
        environment: dispute.environment,
      });

      // 🔥 PUBLISH DISPUTE EVENT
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

  async resolveDispute(
    disputeId: string,
    outcome: "WON" | "LOST",
    pathEnvironment: "test" | "live",
  ) {
    const lockKey = `dispute:resolve:${disputeId}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    if (!lock) throw new Error("Dispute resolution in progress");

    try {
      const dispute = await this.shardRouter.executeGlobal(async (db) => {
        return db.dispute.findUnique({
          where: { id: disputeId },
          include: { merchant: true, transaction: true },
        });
      });

      if (!dispute) throw new Error("Dispute not found");

      const disputeEnv = dispute.environment === "LIVE" ? "live" : "test";
      if (disputeEnv !== pathEnvironment)
        throw new Error(
          `Cannot dispute ${
            dispute.environment
          }, transaction in ${pathEnvironment.toUpperCase()} environment`,
        );
      if (dispute.status !== DisputeStatus.OPEN)
        throw new Error("Dispute already resolved");

      const merchantUserId = dispute.merchant.userId;
      const balanceField = this.getBalanceField(dispute.environment);
      const balanceHelper = new BalanceHelper(this.shardRouter);

      const resolvedDispute = await this.shardRouter.executeScoped(
        merchantUserId,
        async (db) => {
          return db.$transaction(async (tx) => {
            const updatedDispute = await tx.dispute.update({
              where: { id: disputeId },
              data: { status: outcome, resolvedAt: new Date() },
            });

            const txnId = dispute.transactionId;
            if (outcome === "LOST") {
              await balanceHelper.adjustBalanceOnTx(
                tx,
                merchantUserId,
                balanceField,
                parseFloat(dispute.amount.toString()),
                {
                  hold: false,
                  reason: "DISPUTE_RELEASE",
                  metadata: { disputeId: disputeId },
                },
              );
              await tx.transaction.update({
                where: { id: txnId },
                data: { status: TransactionStatus.DISPUTED },
              });
            } else if (outcome === "WON") {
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
        actor: "admin",
        actorType: "ADMIN",
        disputeId: resolvedDispute.id,
        outcome,
        environment: resolvedDispute.environment,
      });

      // PUBLISH DISPUTE RESOLVED EVENT
      const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
      if (shouldPublishEvents) {
        try {
          await this.kafka.publishDisputeResolved(
            disputeId,
            dispute.transactionId,
            dispute.merchantId,
            outcome,
            dispute.environment,
          );
          Logger.info("Dispute resolved event published", {
            disputeId,
            outcome,
          });
        } catch (kafkaError: any) {
          Logger.error("Failed to publish dispute resolved event", {
            error: kafkaError.message,
            disputeId,
          });
        }
      }

      return {
        data: resolvedDispute,
        message: `Dispute resolved as ${outcome}`,
      };
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }
  async getDisputes(
    merchantId: string,
    pathEnvironment: "test" | "live",
    status?: "OPEN" | "WON" | "LOST",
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
