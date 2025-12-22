// backend/services/payment/src/service/payment.service.ts
import crypto from "crypto";
import {
  Dispute,
  Environment,
  PaymentIntentStatus,
  PaymentMethod,
} from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { Logger, PaymentLogger } from "@shared/logger/logger";
import { RiskScoringService } from "../risk/risk.service";
import { WebhookService } from "../../../webhook/src/service/webhook.service";
import { velocityCheckService } from "../../../merchant/src/service/velocity-check";
import ipinfo from "ipinfo";
import { CacheService } from "../cache/cache.service";
import { PaymentActorService } from "./payment.actor.service";
import {
  CreateDisputeInput,
  CreatePaymentIntentInput,
  RefundPaymentInput,
} from "../types/payment.types";
import { buildMerchantContext } from "@shared/domain/merchant/merchant.context.factory";
import { PaymentRouter } from "@shared/domain/payments/payment.router";
import { EnvironmentResolver } from "@shared/domain/environment/environment.resolver";
import { MerchantMode } from "@shared/domain/environment/merchant.mode";
import { LimitedModeGuard } from "@shared/domain/environment/limited.mode.guard";
import { BalanceHelper } from "../utils/balanceHelper";

export class PaymentService {
  private static readonly FEE_PERCENTAGE = 0.029;
  private static readonly FEE_FIXED = 0.3;
  private static readonly INTENT_EXPIRY_MINUTES = 60;
  private cacheService: CacheService;
  private actorService: PaymentActorService;

  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
    private kafka: KafkaProducer
  ) {
    this.cacheService = new CacheService(redis);
    this.actorService = new PaymentActorService(shardRouter);
    RiskScoringService.initialize(shardRouter);
    WebhookService.initialize(shardRouter);
  }

  /**
   * Helper: Find merchant's userId by searching all shards
   * This is necessary because merchantId is NOT the sharding key
   */
  private async findMerchantUserId(merchantId: string): Promise<string> {
    for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
      const db = this.shardRouter.shards.get(i);
      if (!db) continue;

      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      });

      if (merchant) {
        Logger.info("Found merchant userId", {
          merchantId,
          userId: merchant.userId,
          shardIndex: i,
        });
        return merchant.userId;
      }
    }

    throw new Error(`Merchant not found: ${merchantId}`);
  }

  /** get balance for specific environment */
  private getBalanceField(
    environment: Environment
  ): "liveBalance" | "testBalance" {
    return environment === "LIVE" ? "liveBalance" : "testBalance";
  }

  // ================= CREATE PAYMENT INTENT =================
  async createPaymentIntent(
    input: CreatePaymentIntentInput,
    environment: Environment
  ) {
    const {
      merchantId,
      amount,
      currency = "USD",
      description,
      ipAddress,
      deviceFingerprint,
      userAgent,
      bankAccountNumber,
      senderName,
      merchantCustomerRef,
      metadata,
    } = input;

    const lockKey = `intent:create:${merchantId}:${environment}`;
    const lockValue = await this.redis.acquireLock(lockKey, 30);

    if (!lockValue) {
      throw new Error("Intent creation is locked");
    }

    try {
      // find merchant's userId (CRITICAL - merchantId is NOT the sharding key)
      const merchantUserId = await this.findMerchantUserId(merchantId);

      // find or create PaymentActor
      const { id: paymentActorId, isNew: isNewActor } =
        await this.actorService.findOrCreatePaymentActor(
          {
            deviceFingerprint,
            ipAddress,
            bankAccountNumber,
            senderName,
            country: await PaymentService.getCountryFromIP(ipAddress),
            userAgent,
          },
          merchantUserId
        );

      // verify merchant and create payment intent
      // CRITICAL: Use merchantUserId (not merchantId) as sharding key
      const paymentIntent = await this.shardRouter.executeOnShard(
        merchantUserId,
        async (db) => {
          const merchant = await db.merchant.findUnique({
            where: { id: merchantId },
          });

          if (!merchant) throw new Error(`Merchant not found: ${merchantId}`);
          const merchantMode = EnvironmentResolver.resolve(merchant);
          if (environment === "LIVE") {
            // live environment requires KYC approval
            if (!merchant.isVerified) {
              throw new Error("Live payments require KYC approval");
            }
            if (merchantMode === MerchantMode.TEST) {
              throw new Error(
                "Merchant is in test mode. Complete KYC to process live payments"
              );
            }
            if (merchantMode === MerchantMode.SUSPENDED) {
              throw new Error("Merchant account is suspended");
            }
          }

          const merchantContext = buildMerchantContext(merchant);
          // get tier limits
          const [tierLimit, velocityLimit] = await Promise.all([
            this.cacheService.getTierLimit(merchantContext.tier),
            this.cacheService.getVelocityLimit(merchantContext.tier),
          ]);

          if (!tierLimit || !velocityLimit) {
            throw new Error(`Limits not found for tier: ${merchant.tier}`);
          }

          if (amount > Number(tierLimit.maxAmount)) {
            throw new Error(
              `Amount ${amount} exceeds tier limit ${tierLimit.maxAmount}`
            );
          }

          // check velocity
          const velocityCheck = await velocityCheckService.checkVelocityLimits(
            merchantId,
            amount,
            velocityLimit,
            environment
          );

          if (!velocityCheck.allowed) {
            throw new Error(velocityCheck.reason || "Velocity limit exceeded");
          }

          const expiresAt = new Date(
            Date.now() + PaymentService.INTENT_EXPIRY_MINUTES * 60000
          );

          // create payment intent
          return db.paymentIntent.create({
            data: {
              merchantId,
              paymentActorId,
              merchantCustomerRef,
              amount: new Decimal(amount),
              currency,
              description: description || "",
              metadata: metadata ? JSON.stringify(metadata) : "{}",
              status: PaymentIntentStatus.REQUIRES_CONFIRMATION,
              environment,
              expiresAt,
            },
          });
        }
      );

      // calculate risk score
      const country = await PaymentService.getCountryFromIP(ipAddress);
      const riskResult = await RiskScoringService.calculateRiskScore(
        {
          paymentIntentId: paymentIntent.id,
          paymentActorId,
          amount,
          currency,
          ipAddress,
          country,
          deviceFingerprint,
        },
        merchantUserId // risk scores are sharded by paymentActorId
      );

      Logger.info("Risk scoring completed", {
        paymentIntentId: paymentIntent.id,
        paymentActorId,
        riskScore: riskResult.score,
        riskLevel: riskResult.level,
        isNewActor,
      });

      PaymentLogger.intentCreated(merchantId, paymentIntent.id, amount);

      // send webhook
      try {
        await WebhookService.sendWebhook({
          event: WebhookService.EVENTS.PAYMENT_INTENT_CREATED,
          merchantId,
          data: {
            id: paymentIntent.id,
            amount,
            currency,
            environment,
            riskScore: riskResult.score,
            riskLevel: riskResult.level,
            merchantCustomerRef,
          },
        });
      } catch (webhookError: any) {
        Logger.error("Webhook failed", { error: webhookError.message });
      }

      // return paymentIntent;
      return {
        id: paymentIntent.id,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        status: paymentIntent.status,
        environment: paymentIntent.environment,
        riskScore: riskResult.score,
        riskLevel: riskResult.level,
        recommendation: riskResult.recommendation,
        expiresAt: paymentIntent.expiresAt,
      };
    } finally {
      await this.redis.releaseLock(lockKey, lockValue);
    }
  }

  // ================= CONFIRM PAYMENT =================
  async confirmPaymentIntent(
    paymentIntentId: string,
    pathEnvironment: "test" | "live"
  ) {
    const lockKey = `intent:confirm:${paymentIntentId}`;
    const lock = await this.redis.acquireLock(lockKey, 30); // 30 sec lock
    if (!lock) throw new Error("Intent already locked");

    try {
      // find the intent across shards
      let intent: {
        id: string;
        status: string;
        expiresAt: Date;
        environment: Environment;
        merchantId: string;
        merchantUserId: string;
      } | null = null;

      for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
        const db = this.shardRouter.shards.get(i);
        if (!db) continue;

        const candidate = await db.paymentIntent.findUnique({
          where: { id: paymentIntentId },
          select: {
            id: true,
            status: true,
            expiresAt: true,
            environment: true,
            merchantId: true,
            merchant: { select: { userId: true } },
          },
        });

        if (candidate) {
          intent = {
            ...candidate,
            merchantUserId: candidate.merchant.userId,
          };
          break;
        }
      }

      if (!intent) throw new Error("Payment intent not found");
      const intentEnv = intent.environment === "LIVE" ? "live" : "test";

      if (intentEnv !== pathEnvironment) {
        throw new Error(
          `Environment mismatch: intent is ${
            intent.environment
          }, request is ${pathEnvironment.toUpperCase()}`
        );
      }
      if (intent.expiresAt < new Date())
        throw new Error("Payment intent expired");
      if (intent.status !== PaymentIntentStatus.REQUIRES_CONFIRMATION)
        throw new Error(
          `Payment intent already ${intent.status.toLowerCase()}`
        );

      // update using merchantUserId as shard key
      const updated = await this.shardRouter.executeOnShard(
        intent.merchantUserId,
        async (db) => {
          return db.paymentIntent.update({
            where: { id: paymentIntentId },
            data: {
              status: PaymentIntentStatus.PROCESSING,
              confirmedAt: new Date(),
            },
            select: {
              id: true,
              status: true,
              confirmedAt: true,
              environment: true,
            }, // avoid FK errors
          });
        }
      );

      return updated;
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  // ================= PROCESS PAYMENT =================
  async processPayment(
    input: {
      paymentIntentId: string;
      paymentMethod: PaymentMethod;
      cardToken?: string;
      cardLast4?: string;
      cardBrand?: string;
      senderBankName?: string;
      senderAccountLast4?: string;
      ipAddress?: string;
      userAgent?: string;
    },
    pathEnvironment: "test" | "live"
  ) {
    const {
      paymentIntentId,
      paymentMethod,
      cardToken,
      cardLast4,
      cardBrand,
      senderBankName,
      senderAccountLast4,
      ipAddress,
      userAgent,
    } = input;

    const lockKey = `payment:${paymentIntentId}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    if (!lock) throw new Error("Payment already processing");

    try {
      // locate payment intent across shards
      let paymentIntent: any | null = null;
      let merchantUserId: string | null = null;

      for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
        const db = this.shardRouter.shards.get(i);
        if (!db) continue;

        const found = await db.paymentIntent.findUnique({
          where: { id: paymentIntentId },
          include: {
            paymentActor: true,
            merchant: true,
            riskScore: true,
          },
        });

        if (found) {
          paymentIntent = found;
          merchantUserId = found.merchant.userId;
          break;
        }
      }

      if (!paymentIntent || !merchantUserId) {
        throw new Error("Payment intent not found");
      }

      const intentEnv = paymentIntent.environment === "LIVE" ? "live" : "test";

      if (intentEnv !== pathEnvironment) {
        throw new Error(
          `Environment mismatch: intent is ${
            paymentIntent.environment
          }, request is ${pathEnvironment.toUpperCase()}`
        );
      }
      // check if intent has expired
      if (paymentIntent.expiresAt && paymentIntent.expiresAt < new Date()) {
        await this.shardRouter.executeOnShard(merchantUserId, async (db) =>
          db.paymentIntent.update({
            where: { id: paymentIntentId },
            data: { status: "FAILED" },
          })
        );
        throw new Error("Payment intent has expired");
      }

      // extract values BEFORE transaction (CRITICAL FIX)
      const amount = Number(paymentIntent.amount);
      const currency = paymentIntent.currency;
      const environment = paymentIntent.environment;
      const merchantId = paymentIntent.merchantId;
      const merchant = paymentIntent.merchant;
      const paymentActorId = paymentIntent.paymentActorId;
      const riskScore = paymentIntent.riskScore?.score ?? 0;
      const riskLevel = paymentIntent.riskLevel;

      // calculate fees
      const fee =
        amount * PaymentService.FEE_PERCENTAGE + PaymentService.FEE_FIXED;
      const netAmount = amount - fee;

      const merchantMode = EnvironmentResolver.resolve(merchant);
      const railType = PaymentRouter.route(merchant);
      if (merchantMode === MerchantMode.SUSPENDED)
        throw new Error("Merchant account is suspended");

      if (environment === "LIVE") {
        if (merchantMode === MerchantMode.TEST) {
          throw new Error("Cannot process live payments in test mode");
        }
        if (!merchant.isVerified) {
          throw new Error("Merchant not verified for live payments");
        }
      }

      // limited mode checks
      if (railType === "LIMITED_REAL_RAILS" && environment === "LIVE") {
        const limits = await this.cacheService.getLimitedModeLimits();
        await LimitedModeGuard.enforce(
          this.shardRouter,
          merchantUserId,
          merchantId,
          amount,
          limits
        );
      } /** TODO: STILL CHECK OTHER RAILS */
      const shouldSimulate =
        environment === "TEST" || PaymentRouter.shouldSimulate(merchant);

      let gateway: any;
      if (shouldSimulate) {
        gateway = await PaymentService.simulatePaymentGateway(
          amount,
          paymentMethod,
          riskScore
        );
      } else {
        // REAL rails for LIVE environment
        // gateway = await this.railsService.processPayment(...)
        // For now, simulate but mark as real
        gateway = await PaymentService.simulatePaymentGateway(
          amount,
          paymentMethod,
          riskScore
        );
      }

      const transactionId = crypto.randomUUID();
      const status = gateway?.success ? "SUCCEEDED" : "FAILED";
      const now = new Date();

      // execute DB updates in atomic transaction with increased timeout
      const result = await this.shardRouter.executeOnShard(
        merchantUserId,
        async (db) =>
          db.$transaction(
            async (tx) => {
              // re-fetch intent inside transaction for locking
              const intent = await tx.paymentIntent.findUnique({
                where: { id: paymentIntentId },
                select: {
                  id: true,
                  status: true,
                  merchantId: true,
                  riskLevel: true,
                },
              });

              if (!intent) {
                throw new Error("Payment intent not found");
              }

              if (
                !["REQUIRES_CONFIRMATION", "PROCESSING"].includes(intent.status)
              ) {
                throw new Error(
                  `Payment already ${intent.status.toLowerCase()}`
                );
              }

              if (intent.riskLevel === "BLOCKED") {
                await tx.paymentIntent.update({
                  where: { id: paymentIntentId },
                  data: { status: "FAILED" },
                });
                throw new Error("Payment blocked due to risk");
              }

              // create transaction record
              await tx.transaction.create({
                data: {
                  id: transactionId,
                  paymentIntentId,
                  merchantId,
                  paymentActorId,
                  amount,
                  fee,
                  netAmount,
                  currency,
                  environment,
                  status,
                  paymentMethod,
                  cardLast4: paymentMethod === "CARD" ? cardLast4 : null,
                  cardBrand: paymentMethod === "CARD" ? cardBrand : null,
                  cardToken: paymentMethod === "CARD" ? cardToken : null,
                  senderBankName:
                    paymentMethod === "BANK_TRANSFER" ? senderBankName : null,
                  senderAccountMasked:
                    paymentMethod === "BANK_TRANSFER"
                      ? senderAccountLast4
                      : null,
                  failureReason: gateway.success ? null : gateway.failureReason,
                  failureCode: gateway.success ? null : gateway.failureCode,
                  ipAddress,
                  userAgent,
                  riskScore,
                  riskLevel,
                  createdAt: now,
                  processedAt: now,
                },
              });

              // update paymentIntent status
              await tx.paymentIntent.update({
                where: { id: paymentIntentId },
                data: {
                  status,
                  paymentMethod,
                  capturedAt: gateway.success ? now : null,
                },
              });

              // update merchant balance and log (only on success)
              if (gateway.success) {
                const balanceField = this.getBalanceField(environment);
                // get current balance before update
                const currentMerchant = await tx.merchant.findUnique({
                  where: { id: merchantId },
                  select: { [balanceField]: true },
                });

                if (!currentMerchant) throw new Error("Merchant not found");

                const balanceBefore = Number(currentMerchant[balanceField]);
                const balanceAfter = balanceBefore + netAmount;

                // update balance
                await tx.merchant.update({
                  where: { id: merchantId },
                  data: {
                    [balanceField]: balanceAfter,
                    updatedAt: now,
                  },
                });

                // log balance change
                await tx.balanceLog.create({
                  data: {
                    merchantId,
                    amount: netAmount,
                    balanceBefore,
                    balanceAfter,
                    environment,
                    reason: `Payment received - Transaction ${transactionId}`,
                    createdAt: now,
                  },
                });
              }

              return {
                transactionId,
                status: status as "SUCCEEDED" | "FAILED",
                environment,
                amount,
                fee,
                netAmount,
              };
            },
            {
              maxWait: 10000, // maximum time to wait for transaction to start (10s)
              timeout: 15000, // maximum time for transaction to complete (15s)
            }
          )
      );

      // a post-transaction operations (async, non-blocking)
      // update actor metrics (don't await, fire and forget)
      if (paymentActorId) {
        this.actorService
          .updateActorMetrics(
            merchantUserId,
            paymentActorId,
            amount,
            riskScore,
            gateway.success
          )
          .catch((err) =>
            Logger.error("Failed to update actor metrics", {
              error: err.message,
              paymentActorId,
            })
          );
      }

      Logger.info("Payment processed", {
        transactionId: result.transactionId,
        status: result.status,
        environment: result.environment,
        amount: result.amount,
      });

      PaymentLogger.paymentCompleted(
        paymentIntentId,
        result.transactionId,
        result.amount
      );

      // send webhooks (async, don't block)
      if (gateway.success) {
        WebhookService.sendPaymentSucceeded(result.transactionId).catch((err) =>
          Logger.error("Webhook failed", { error: err.message })
        );
      } else {
        WebhookService.sendPaymentFailed(result.transactionId).catch((err) =>
          Logger.error("Webhook failed", { error: err.message })
        );
      }

      return result;
    } catch (error: any) {
      Logger.error("Payment processing failed", {
        paymentIntentId,
        error: error.message,
        stack: error.stack,
      });
      throw error;
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  async getPaymentIntent(id: string, pathEnvironment: "test" | "live") {
    // Search all shards since we don't have merchantId
    for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
      const db = this.shardRouter.shards.get(i);
      if (!db) continue;

      const paymentIntent = await db.paymentIntent.findFirst({
        where: { id },
        include: {
          transaction: true,
          merchant: {
            select: { businessName: true },
          },
          riskScore: true,
        },
      });

      if (paymentIntent) {
        // Verify environment matches
        const intentEnv =
          paymentIntent.environment === "LIVE" ? "live" : "test";

        if (intentEnv !== pathEnvironment) {
          throw new Error(
            `Environment mismatch: intent is ${
              paymentIntent.environment
            }, request is ${pathEnvironment.toUpperCase()}`
          );
        }
        return paymentIntent;
      }
    }

    return null;
  }

  // ==================== REFUNDS ====================
  async createRefund(
    input: RefundPaymentInput,
    pathEnvironment: "test" | "live"
  ) {
    const { transactionId, amount, reason, notes } = input;

    const lockKey = `refund:create:${transactionId}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    if (!lock) throw new Error("Refund already in progress");

    try {
      // find transaction across shards
      let transaction = null;
      for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
        const db = this.shardRouter.shards.get(i);
        if (!db) continue;

        transaction = await db.transaction.findUnique({
          where: { id: transactionId },
          include: { merchant: true },
        });

        if (transaction) break;
      }

      if (!transaction) throw new Error("Transaction not found");

      const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
      if (txnEnv !== pathEnvironment)
        throw new Error(
          `Cannot refund ${
            transaction.environment
          }, transaction in ${pathEnvironment.toUpperCase()} environment`
        );

      const merchantUserId = transaction.merchant.userId;
      const balanceField = this.getBalanceField(transaction.environment);
      const refundAmount = amount || parseFloat(transaction.amount.toString());
      const balanceHelper = new BalanceHelper(this.shardRouter);

      // Critical: create refund + adjust balance in transaction
      const createdRefund = await this.shardRouter.executeOnShard(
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
              0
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
              }
            );

            // mark refund as succeeded
            await tx.refund.update({
              where: { id: createdRefund.id },
              data: { status: "SUCCEEDED", processedAt: new Date() },
            });

            return createdRefund;
          });
        }
      );

      // Non-critical: update refundedAmount and transaction status outside transaction
      const db = this.shardRouter.getShard(merchantUserId);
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

      // trigger webhook
      await WebhookService.sendRefundCreated(createdRefund.id);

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
    }
  ) {
    const environment = pathEnvironment === "live" ? "LIVE" : "TEST";
    const limit = filters?.limit || 50;
    const offset = filters?.offset || 0;

    return this.shardRouter.executeOnShard(userId, async (db) => {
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
    pathEnvironment: "test" | "live"
  ) {
    const environment = pathEnvironment === "live" ? "LIVE" : "TEST";

    return this.shardRouter.executeOnShard(userId, async (db) => {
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

  // async createRefund(
  //   input: RefundPaymentInput,
  //   pathEnvironment: "test" | "live"
  // ) {
  //   const { transactionId, amount, reason, notes } = input;

  //   const lockKey = `refund:create:${transactionId}`;
  //   const lock = await this.redis.acquireLock(lockKey, 60);

  //   if (!lock) throw new Error("Refund already in progress");

  //   try {
  //     // find transaction and merchantUserId across shards
  //     let transaction = null;
  //     for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
  //       const db = this.shardRouter.shards.get(i);
  //       if (!db) continue;

  //       transaction = await db.transaction.findUnique({
  //         where: { id: transactionId },
  //         include: { merchant: true },
  //       });

  //       if (transaction) break;
  //     }

  //     if (!transaction) throw new Error("Transaction not found");

  //     const txnEnv = transaction.environment === "LIVE" ? "live" : "test";

  //     if (txnEnv !== pathEnvironment) {
  //       throw new Error(
  //         `Cannot refund ${
  //           transaction.environment
  //         }, transaction in ${pathEnvironment.toUpperCase()} environment`
  //       );
  //     }

  //     const merchantUserId = transaction.merchant.userId;
  //     const environment = transaction.environment;
  //     const originalTransactionAmount = parseFloat(
  //       transaction.amount.toString()
  //     );

  //     // critical operations inside transaction
  //     const createdRefund = await this.shardRouter.executeOnShard(
  //       merchantUserId,
  //       async (db) => {
  //         return db.$transaction(async (tx) => {
  //           // re-fetch transaction with lock
  //           const txn = await tx.transaction.findUnique({
  //             where: { id: transactionId },
  //             include: { merchant: true },
  //           });
  //           if (!txn) throw new Error("Transaction not found");
  //           if (txn.status !== "SUCCEEDED")
  //             throw new Error(
  //               "Can only refund succeeded transactions - it is already probably refunded or not a succeded transaction"
  //             );

  //           const refundAmount = amount || parseFloat(txn.amount.toString());
  //           if (refundAmount > parseFloat(txn.amount.toString()))
  //             throw new Error("Refund amount exceeds transaction amount");

  //           // check merchant balance (environment-specific)
  //           const balanceField = this.getBalanceField(environment);
  //           const merchantBalance = parseFloat(
  //             txn.merchant[balanceField].toString()
  //           );
  //           if (merchantBalance < refundAmount)
  //             throw new Error(
  //               "Insufficient merchant balance to process refund"
  //             );
  //           // check existing refunds inside transaction
  //           const existingRefunds = await tx.refund.findMany({
  //             where: {
  //               transactionId,
  //               status: { in: ["PENDING", "SUCCEEDED"] },
  //             },
  //           });
  //           const totalRefunded = existingRefunds.reduce(
  //             (sum, r) => sum + parseFloat(r.amount.toString()),
  //             0
  //           );
  //           if (
  //             totalRefunded + refundAmount >
  //             parseFloat(txn.amount.toString())
  //           )
  //             throw new Error("Total refunds would exceed transaction amount");

  //           // create refund
  //           const createdRefund = await tx.refund.create({
  //             data: {
  //               transactionId,
  //               merchantId: txn.merchantId,
  //               amount: new Decimal(refundAmount),
  //               environment,
  //               reason,
  //               notes,
  //               status: "PENDING",
  //             },
  //           });

  //           // deduct merchant balance
  //           const oldBalance = parseFloat(
  //             txn.merchant[balanceField].toString()
  //           );
  //           const newBalance = oldBalance - refundAmount;
  //           await tx.merchant.update({
  //             where: { id: txn.merchantId },
  //             data: { [balanceField]: new Decimal(newBalance) },
  //           });

  //           // log balance change
  //           await tx.balanceLog.create({
  //             data: {
  //               merchantId: txn.merchantId,
  //               amount: new Decimal(-refundAmount),
  //               balanceBefore: new Decimal(oldBalance),
  //               balanceAfter: new Decimal(newBalance),
  //               environment,
  //               reason: `Refund for transaction ${transactionId}`,
  //             },
  //           });

  //           // update refund to SUCCEEDED
  //           await tx.refund.update({
  //             where: { id: createdRefund.id },
  //             data: { status: "SUCCEEDED", processedAt: new Date() },
  //           });

  //           // update transaction refunded amount
  //           await tx.transaction.update({
  //             where: { id: transactionId },
  //             data: {
  //               refundedAmount: {
  //                 increment: refundAmount,
  //               },
  //             },
  //           });
  //           return createdRefund;
  //         });
  //       }
  //     );

  //     // heavy read operations outside transaction
  //     const db = this.shardRouter.getShard(merchantUserId);
  //     const updatedTransaction = await db.transaction.findUnique({
  //       where: { id: transactionId },
  //       select: { amount: true, refundedAmount: true },
  //     });
  //     // const allSucceededRefunds = await db.refund.findMany({
  //     //   where: { transactionId, status: "SUCCEEDED" },
  //     // });

  //     // const totalRefund = allSucceededRefunds.reduce(
  //     //   (sum, r) => sum + parseFloat(r.amount.toString()),
  //     //   0
  //     // );

  //     // if (totalRefund >= originalTransactionAmount) {
  //     //   await db.transaction.update({
  //     //     where: { id: transactionId },
  //     //     data: { status: "REFUNDED" },
  //     //   });
  //     // }
  //     if (updatedTransaction) {
  //       const totalAmount = parseFloat(updatedTransaction.amount.toString());
  //       const totalRefunded = parseFloat(
  //         updatedTransaction.refundedAmount.toString()
  //       );

  //       if (totalRefunded >= totalAmount) {
  //         await db.transaction.update({
  //           where: { id: transactionId },
  //           data: { status: "REFUNDED" },
  //         });
  //       } else if (totalRefunded > 0) {
  //         await db.transaction.update({
  //           where: { id: transactionId },
  //           data: { status: "PARTIALLY_REFUNDED" },
  //         });
  //       }
  //     }

  //     // trigger webhook outside transaction
  //     await WebhookService.sendRefundCreated(createdRefund.id);

  //     Logger.info("Refund processed successfully", {
  //       refundId: createdRefund.id,
  //       amount: createdRefund.amount.toString(),
  //       environment,
  //       transactionId,
  //     });

  //     return {
  //       refund: createdRefund,
  //       refundAmount: parseFloat(createdRefund.amount.toString()),
  //     };
  //   } catch (error: any) {
  //     Logger.error("Refund creation failed", {
  //       transactionId,
  //       error: error.message,
  //       stack: error.stack,
  //     });
  //     throw error;
  //   } finally {
  //     await this.redis.releaseLock(lockKey, lock);
  //   }
  // }

  // ==================== DISPUTES ====================
  async createDispute(
    input: CreateDisputeInput,
    pathEnvironment: "test" | "live"
  ) {
    const { transactionId, amount, reason } = input;

    const lockKey = `dispute:create:${transactionId}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    if (!lock) throw new Error("Dispute already in progress");

    try {
      // find transaction across shards
      let transaction = null;
      for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
        const db = this.shardRouter.shards.get(i);
        if (!db) continue;

        transaction = await db.transaction.findUnique({
          where: { id: transactionId },
          include: { merchant: true, dispute: true },
        });

        if (transaction) break;
      }

      if (!transaction) throw new Error("Transaction not found");

      const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
      if (txnEnv !== pathEnvironment)
        throw new Error(
          `Cannot dispute ${
            transaction.environment
          }, transaction in ${pathEnvironment.toUpperCase()} environment`
        );

      if (transaction.status !== "SUCCEEDED")
        throw new Error("Can only dispute succeeded transactions");
      if (transaction.dispute && transaction.dispute.length > 0)
        throw new Error("Transaction already has an active dispute");

      const merchantUserId = transaction.merchant.userId;
      const environment = transaction.environment;
      const disputeAmount = amount || parseFloat(transaction.amount.toString());
      const balanceField = this.getBalanceField(environment);

      const balanceHelper = new BalanceHelper(this.shardRouter);

      // create dispute and hold funds atomically
      const dispute = await this.shardRouter.executeOnShard(
        merchantUserId,
        async (db) => {
          return db.$transaction(async (tx) => {
            // create dispute
            const newDispute = await tx.dispute.create({
              data: {
                transactionId,
                merchantId: transaction.merchantId,
                amount: new Decimal(disputeAmount),
                environment,
                reason,
                status: "OPEN",
              },
            });

            // adjust balance and log on the same transaction
            await balanceHelper.adjustBalanceOnTx(
              tx,
              merchantUserId,
              balanceField,
              disputeAmount,
              {
                hold: true,
                reason: "DISPUTE_HOLD",
                metadata: { disputeId: newDispute.id },
              }
            );

            return newDispute;
          });
        }
      );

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
    pathEnvironment: "test" | "live"
  ) {
    const lockKey = `dispute:resolve:${disputeId}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    if (!lock) throw new Error("Dispute resolution in progress");

    try {
      // find dispute across shards
      let dispute = null;
      for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
        const db = this.shardRouter.shards.get(i);
        if (!db) continue;

        dispute = await db.dispute.findUnique({
          where: { id: disputeId },
          include: { merchant: true, transaction: true },
        });

        if (dispute) break;
      }

      if (!dispute) throw new Error("Dispute not found");

      const disputeEnv = dispute.environment === "LIVE" ? "live" : "test";
      if (disputeEnv !== pathEnvironment)
        throw new Error(
          `Cannot dispute ${
            dispute.environment
          }, transaction in ${pathEnvironment.toUpperCase()} environment`
        );
      if (dispute.status !== "OPEN")
        throw new Error("Dispute already resolved");

      const merchantUserId = dispute.merchant.userId;
      // const merchantId = dispute.merchant.id;
      const balanceField = this.getBalanceField(dispute.environment);
      const balanceHelper = new BalanceHelper(this.shardRouter);

      const resolvedDispute = await this.shardRouter.executeOnShard(
        merchantUserId,
        async (db) => {
          return db.$transaction(async (tx) => {
            // Update dispute status
            const updatedDispute = await tx.dispute.update({
              where: { id: disputeId },
              data: { status: outcome, resolvedAt: new Date() },
            });

            const txnId = dispute.transactionId;
            // Adjust held funds depending on outcome
            if (outcome === "LOST") {
              // release held funds back to merchant
              await balanceHelper.adjustBalanceOnTx(
                tx,
                merchantUserId,
                // merchantId,
                balanceField,
                parseFloat(dispute.amount.toString()),
                {
                  hold: false,
                  reason: "DISPUTE_RELEASE",
                  metadata: { disputeId: disputeId },
                }
              );
              await tx.transaction.update({
                where: { id: txnId },
                data: { status: "DISPUTED" },
              });
            } else if (outcome === "WON") {
              // optionally, i can keep funds deducted for refund/penalty
              // implement the custom logic here
              await tx.transaction.update({
                where: { id: txnId },
                data: { status: "SUCCEEDED" }, // CHANGE LATER
              });
            }

            return updatedDispute;
          });
        }
      );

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
    status?: "OPEN" | "WON" | "LOST"
  ) {
    const disputes: Dispute[] = [];
    const env = pathEnvironment === "live" ? "LIVE" : "TEST";

    for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
      const db = this.shardRouter.shards.get(i);
      if (!db) continue;

      const shardDisputes = await db.dispute.findMany({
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

      disputes.push(...shardDisputes);
    }

    return disputes;
  }

  // async createDispute(input: CreateDisputeInput) {
  //   const { transactionId, amount, reason } = input;

  //   // acquire lock to prevent double dispute creation
  //   const lockKey = `dispute:create:${transactionId}`;
  //   const lock = await this.redis.acquireLock(lockKey, 60);
  //   if (!lock) throw new Error("Dispute already in progress");

  //   try {
  //     // find transaction across shards
  //     let transaction = null;
  //     for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
  //       const db = this.shardRouter.shards.get(i);
  //       if (!db) continue;

  //       transaction = await db.transaction.findUnique({
  //         where: { id: transactionId },
  //         include: { merchant: true, dispute: true },
  //       });

  //       if (transaction) break;
  //     }

  //     if (!transaction) throw new Error("Transaction not found");
  //     if (transaction.status !== "SUCCEEDED") {
  //       throw new Error("Can only dispute succeeded transactions");
  //     }
  //     if (transaction.dispute && transaction.dispute.length > 0) {
  //       throw new Error("Transaction already has an active dispute");
  //     }

  //     const merchantUserId = transaction.merchant.userId;
  //     const environment = transaction.environment;
  //     const disputeAmount = amount || parseFloat(transaction.amount.toString());

  //     // create dispute and hold funds in a transaction
  //     const dispute = await this.shardRouter.executeOnShard(
  //       merchantUserId,
  //       async (db) => {
  //         return db.$transaction(async (tx) => {
  //           // create dispute
  //           const newDispute = await tx.dispute.create({
  //             data: {
  //               transactionId,
  //               merchantId: transaction.merchantId,
  //               amount: new Decimal(disputeAmount),
  //               environment,
  //               reason,
  //               status: "OPEN",
  //             },
  //           });

  //           // fetch merchant balance
  //           const balanceField = this.getBalanceField(environment);
  //           const currentMerchant = await tx.merchant.findUnique({
  //             where: { id: transaction.merchantId },
  //             select: { [balanceField]: true, heldBalance: true },
  //           });

  //           if (!currentMerchant) throw new Error("Merchant not found");

  //           const availableBalance = parseFloat(
  //             currentMerchant[balanceField].toString()
  //           );
  //           if (availableBalance < disputeAmount)
  //             throw new Error("Insufficient balance to hold for dispute");

  //           const oldBalance = availableBalance;
  //           const newBalance = oldBalance - disputeAmount;
  //           const oldHeldBalance = parseFloat(
  //             currentMerchant.heldBalance.toString()
  //           );
  //           const newHeldBalance = oldHeldBalance + disputeAmount;

  //           // update merchant balances
  //           await tx.merchant.update({
  //             where: { id: transaction.merchantId },
  //             data: {
  //               [balanceField]: new Decimal(newBalance),
  //               heldBalance: new Decimal(newHeldBalance),
  //             },
  //           });

  //           // log balance change
  //           await tx.balanceLog.create({
  //             data: {
  //               merchantId: transaction.merchantId,
  //               amount: new Decimal(-disputeAmount),
  //               balanceBefore: new Decimal(oldBalance),
  //               balanceAfter: new Decimal(newBalance),
  //               environment,
  //               reason: "DISPUTE_HOLD",
  //               metadata: {
  //                 disputeId: newDispute.id,
  //                 message: `Held ${disputeAmount} for dispute`,
  //               },
  //             },
  //           });

  //           return newDispute;
  //         });
  //       }
  //     );

  //     return {
  //       data: dispute,
  //       message: "Dispute created and funds held successfully",
  //     };
  //   } finally {

  //     await this.redis.releaseLock(lockKey, lock);
  //   }
  // }

  // ==================== HELPERS ====================
  protected static async simulatePaymentGateway(
    amount: number,
    method: PaymentMethod,
    riskScore?: number
  ): Promise<{
    success: boolean;
    failureReason?: string;
    failureCode?: string;
  }> {
    await new Promise((resolve) =>
      setTimeout(resolve, 500 + Math.random() * 1000)
    );

    let failureRate = 0.05;
    if (riskScore) {
      if (riskScore > 80) failureRate = 0.3;
      else if (riskScore > 60) failureRate = 0.15;
      else if (riskScore > 40) failureRate = 0.1;
    }

    if (Math.random() < failureRate) {
      const failures = [
        { reason: "Insufficient funds", code: "insufficient_funds" },
        { reason: "Card declined", code: "card_declined" },
        { reason: "Invalid card", code: "invalid_card" },
        { reason: "Suspected fraud", code: "fraud_suspected" },
      ];
      const failure = failures[Math.floor(Math.random() * failures.length)];
      return {
        success: false,
        failureReason: failure.reason,
        failureCode: failure.code,
      };
    }

    return { success: true };
  }

  protected static async getCountryFromIP(
    ip?: string
  ): Promise<string | undefined> {
    if (!ip) return undefined;
    try {
      const token = process.env.IPINFO_TOKEN;
      const info = await ipinfo(ip, token ? { token } : undefined);
      return info.country;
    } catch {
      return undefined;
    }
  }
}
