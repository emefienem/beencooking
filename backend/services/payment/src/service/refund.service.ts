import { Environment } from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { AuditLogger, Logger } from "@shared/logger/logger";
// import { WebhookService } from "@shared/domain/webhook/webhook.service";
import { CacheService } from "../cache/cache.service";
import { RefundPaymentInput } from "../types/payment.types";
import { BalanceHelper } from "../utils/balanceHelper";

import { SystemFlagGuard } from "@shared/guard/system.flag.guard";

export class RefundService {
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
  // ==================== REFUNDS ====================
  async createRefund(
    input: RefundPaymentInput,
    pathEnvironment: "test" | "live",
  ) {
    const { transactionId, amount, reason, notes } = input;

    const lockKey = `refund:create:${transactionId}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    if (!lock) throw new Error("Refund already in progress");

    try {
      const transaction = await this.shardRouter.executeGlobal(async (db) => {
        return db.transaction.findUnique({
          where: { id: transactionId },
          include: { merchant: true },
        });
      });

      if (!transaction) throw new Error("Transaction not found");

      const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
      if (txnEnv !== pathEnvironment)
        throw new Error(
          `Cannot refund ${
            transaction.environment
          }, transaction in ${pathEnvironment.toUpperCase()} environment`,
        );

      const merchantUserId = transaction.merchant.userId;
      const balanceField = this.getBalanceField(transaction.environment);
      const refundAmount = amount || parseFloat(transaction.amount.toString());
      const balanceHelper = new BalanceHelper(this.shardRouter);

      const createdRefund = await this.shardRouter.executeScoped(
        merchantUserId,
        async (db) => {
          return db.$transaction(async (tx) => {
            const txn = await tx.transaction.findUnique({
              where: { id: transactionId },
              include: { merchant: true },
            });
            if (!txn) throw new Error("Transaction not found");
            if (txn.status !== "SUCCEEDED")
              throw new Error("Can only refund succeeded transactions");

            const existingRefunds = await tx.refund.findMany({
              where: {
                transactionId,
                status: { in: ["PENDING", "SUCCEEDED"] },
              },
            });
            const totalRefunded = existingRefunds.reduce(
              (sum, r) => sum + parseFloat(r.amount.toString()),
              0,
            );
            if (
              totalRefunded + refundAmount >
              parseFloat(txn.amount.toString())
            )
              throw new Error("Total refunds would exceed transaction amount");

            const createdRefund = await tx.refund.create({
              data: {
                transactionId,
                merchantId: txn.merchantId,
                amount: new Decimal(refundAmount),
                environment: txn.environment,
                reason,
                notes,
                status: "PENDING",
              },
            });

            await balanceHelper.adjustBalanceOnTx(
              tx,
              merchantUserId,
              balanceField,
              refundAmount,
              {
                hold: false,
                reason: `REFUND for transaction ${transactionId}`,
                metadata: { refundId: createdRefund.id },
              },
            );

            await tx.refund.update({
              where: { id: createdRefund.id },
              data: { status: "SUCCEEDED", processedAt: new Date() },
            });

            return createdRefund;
          });
        },
      );

      const db = this.shardRouter.getClient(merchantUserId);
      const updatedTransaction = await db.transaction.findUnique({
        where: { id: transactionId },
        select: { amount: true, refundedAmount: true },
      });

      if (updatedTransaction) {
        const totalAmount = parseFloat(updatedTransaction.amount.toString());
        const totalRefunded =
          parseFloat(updatedTransaction.refundedAmount.toString()) +
          refundAmount;

        const status =
          totalRefunded >= totalAmount
            ? "REFUNDED"
            : totalRefunded > 0
              ? "PARTIALLY_REFUNDED"
              : "SUCCEEDED";

        await db.transaction.update({
          where: { id: transactionId },
          data: { refundedAmount: { increment: refundAmount }, status },
        });
      }

      AuditLogger.audit("payment.refunded", {
        actor: "merchant",
        actorType: "MERCHANT",
        merchantId: transaction.merchantId,
        refundId: createdRefund.id,
        environment: transaction.environment,
      });

      // 🔥 PUBLISH REFUND EVENT
      const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
      if (shouldPublishEvents) {
        try {
          await this.kafka.publishRefundCreated(
            createdRefund.id,
            transactionId,
            transaction.merchantId,
            refundAmount,
            transaction.currency,
            reason,
            transaction.environment,
          );
          Logger.info("Refund created event published", {
            refundId: createdRefund.id,
          });
        } catch (kafkaError: any) {
          Logger.error("Failed to publish refund event", {
            error: kafkaError.message,
            refundId: createdRefund.id,
          });
        }
      }

      return {
        refund: createdRefund,
        refundAmount: parseFloat(createdRefund.amount.toString()),
      };
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  async getRefunds(
    merchantId: string,
    userId: string,
    pathEnvironment: "test" | "live",
    filters?: {
      status?: string;
      transactionId?: string;
      startDate?: string;
      endDate?: string;
      limit?: number;
      offset?: number;
    },
  ) {
    const environment = pathEnvironment === "live" ? "LIVE" : "TEST";
    const limit = filters?.limit || 50;
    const offset = filters?.offset || 0;

    return this.shardRouter.executeScoped(userId, async (db) => {
      const where: any = {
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

  async getRefundById(
    refundId: string,
    merchantId: string,
    userId: string,
    pathEnvironment: "test" | "live",
  ) {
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

      if (!refund) throw new Error("Refund not found");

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
