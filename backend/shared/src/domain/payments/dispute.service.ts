/** backend/shared/src/domain/payments/dispute.service.ts */
import Stripe from "stripe";
import {
  DisputeStatus,
  Environment,
  PaymentEventSource,
  PaymentEventType,
  PaymentProvider,
  TransactionStatus,
} from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { AuditLogger, Logger } from "@shared/logger/logger";
import { CacheService } from "@shared/database/cache-service";
import { PaymentEventService } from "./payment.event.service";
import { CreateDisputeInput } from "@shared/types/index.types";
import { BalanceHelper } from "@shared/utils/balance.helper";

const NON_TERMINAL_STATUSES: DisputeStatus[] = [
  DisputeStatus.OPEN,
  DisputeStatus.RESPONSE_SUBMITTED,
  DisputeStatus.UNDER_REVIEW,
];

const TERMINAL_STATUSES: DisputeStatus[] = [
  DisputeStatus.MERCHANT_WON,
  DisputeStatus.CUSTOMER_WON,
];

export class DisputeService {
  private cacheService: CacheService;

  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
    private eventService: PaymentEventService,
  ) {
    this.cacheService = new CacheService(redis, shardRouter);
  }

  private getBalanceField(
    environment: Environment,
  ): "liveBalance" | "testBalance" {
    return environment === "LIVE" ? "liveBalance" : "testBalance";
  }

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
        provider: PaymentProvider.STRIPE,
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
      Logger.info("Dispute already exists for this transaction, skipping", {
        transactionId: transaction.id,
        stripeDisputeId: stripeDispute.id,
      });
      return;
    }

    return this.createDisputeInternal(
      transaction.id,
      stripeDispute.amount / 100,
      stripeDispute.reason,
      {
        environment: "LIVE",
        actor: "stripe_webhook",
        actorType: "SYSTEM",
        provider: PaymentProvider.STRIPE,
        providerDisputeId: stripeDispute.id,
      },
    );
  }

  /** Called from the Adyen webhook on a CHARGEBACK notification. */
  async createDisputeFromAdyenEvent(params: {
    /** pspReference of the ORIGINAL payment, not the chargeback itself —
     *  this is what the transaction's providerChargeId was set to. */
    originalPspReference: string;
    /** pspReference of the chargeback notification itself — used as the
     *  dispute's providerDisputeId for later lookup on CHARGEBACK_REVERSED. */
    chargebackPspReference: string;
    amount: number;
    currency: string;
    reasonCode?: string;
  }) {
    const transaction = await this.shardRouter.executeGlobal((db) =>
      db.transaction.findFirst({
        where: {
          provider: PaymentProvider.ADYEN,
          providerChargeId: params.originalPspReference,
        },
        include: { dispute: true },
      }),
    );

    if (!transaction) {
      Logger.error("Adyen chargeback referenced unknown charge", {
        originalPspReference: params.originalPspReference,
        chargebackPspReference: params.chargebackPspReference,
      });
      return;
    }

    if (transaction.dispute && transaction.dispute.length > 0) {
      Logger.info("Dispute already exists for this transaction, skipping", {
        transactionId: transaction.id,
        chargebackPspReference: params.chargebackPspReference,
      });
      return;
    }

    return this.createDisputeInternal(
      transaction.id,
      params.amount,
      params.reasonCode ?? "chargeback",
      {
        environment: "LIVE",
        actor: "adyen_webhook",
        actorType: "SYSTEM",
        provider: PaymentProvider.ADYEN,
        providerDisputeId: params.chargebackPspReference,
      },
    );
  }

  /** Called from the Adyen webhook on a CHARGEBACK_REVERSED notification */
  async resolveDisputeFromAdyenEvent(params: {
    originalChargebackPspReference: string;
    outcome: "MERCHANT_WON" | "CUSTOMER_WON";
  }) {
    return this.resolveDisputeInternal(
      { providerDisputeId: params.originalChargebackPspReference },
      params.outcome,
      "adyen_webhook",
      "SYSTEM",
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
      // stripeDisputeId?: string;
      provider: PaymentProvider;
      providerDisputeId?: string;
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
                provider: source.provider,
                providerDisputeId: source.providerDisputeId ?? null,
                stripeDisputeId:
                  source.provider === PaymentProvider.STRIPE
                    ? (source.providerDisputeId ?? null)
                    : null,
              },
            });

            await tx.transaction.update({
              where: { id: transactionId },
              data: { status: TransactionStatus.DISPUTE_OPEN },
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

            await this.eventService.recordInTx(tx, {
              transactionId,
              merchantId: transaction.merchantId,
              type: PaymentEventType.DISPUTE_OPENED,
              source:
                source.actorType === "SYSTEM"
                  ? PaymentEventSource.WEBHOOK
                  : PaymentEventSource.API,
              provider: source.provider,
              providerEventId: source.providerDisputeId,
              status: "OPEN",
              metadata: {
                disputeId: newDispute.id,
                amount: disputeAmount,
                reason,
              },
            });

            await tx.outboxEvent.create({
              data: {
                type: "dispute.created",
                aggregateId: newDispute.id,
                aggregateType: "DISPUTE",
                topic: "disputes.events",
                payload: {
                  disputeId: newDispute.id,
                  transactionId,
                  merchantId: transaction.merchantId,
                  amount: disputeAmount,
                  currency: transaction.currency,
                  reason,
                  environment,
                },
              },
            });

            return newDispute;
          });
        },
      );

      AuditLogger.audit("dispute.created", {
        actor: source.actor,
        actorType: source.actorType,
        disputeId: dispute.id,
        merchantId: transaction.merchantId,
        environment: dispute.environment,
      });

      return {
        data: dispute,
        message: "Dispute created and funds held successfully",
      };
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  // ==================== DISPUTES: MERCHANT RESPONSE ====================
  async submitDisputeResponse(
    disputeId: string,
    merchantId: string,
    input: { response: string; evidenceIds?: string[] },
    pathEnvironment: "test" | "live",
  ) {
    const response = input.response?.trim();
    if (!response) throw new Error("A response is required");
    const evidenceIds = input.evidenceIds ?? [];

    const lockKey = `dispute:respond:${disputeId}`;
    const lock = await this.redis.acquireLock(lockKey, 30);
    if (!lock)
      throw new Error("A response is already being submitted for this dispute");

    try {
      const dispute = await this.shardRouter.executeGlobal((db) =>
        db.dispute.findUnique({
          where: { id: disputeId },
          include: { merchant: { select: { userId: true } } },
        }),
      );

      if (!dispute) throw new Error("Dispute not found");
      if (dispute.merchantId !== merchantId) {
        throw new Error("Dispute does not belong to this merchant");
      }

      const expectedEnv = pathEnvironment === "live" ? "LIVE" : "TEST";
      if (dispute.environment !== expectedEnv) {
        throw new Error(
          `Cannot respond to a ${dispute.environment} dispute from a ${expectedEnv} request`,
        );
      }

      if (dispute.status !== DisputeStatus.OPEN) {
        throw new Error(
          `Cannot submit a response — dispute is currently ${dispute.status}`,
        );
      }

      const merchantUserId = dispute.merchant.userId;
      const respondedAt = new Date();

      const updated = await this.shardRouter.executeScoped(
        merchantUserId,
        async (db) => {
          return db.$transaction(async (tx) => {
            const updatedDispute = await tx.dispute.update({
              where: { id: disputeId, status: DisputeStatus.OPEN },
              data: {
                status: DisputeStatus.RESPONSE_SUBMITTED,
                merchantResponse: response,
                evidenceIds,
                respondedAt,
              },
            });

            await this.eventService.recordInTx(tx, {
              transactionId: dispute.transactionId,
              merchantId: dispute.merchantId,
              type: PaymentEventType.DISPUTE_RESPONSE_SUBMITTED,
              source: PaymentEventSource.API,
              status: "RESPONSE_SUBMITTED",
              metadata: { disputeId, evidenceCount: evidenceIds.length },
            });

            await tx.outboxEvent.create({
              data: {
                type: "dispute.response.submitted",
                aggregateId: disputeId,
                aggregateType: "DISPUTE",
                topic: "disputes.events",
                payload: {
                  disputeId,
                  transactionId: dispute.transactionId,
                  merchantId: dispute.merchantId,
                  response,
                  evidenceIds,
                  environment: dispute.environment,
                },
              },
            });

            return updatedDispute;
          });
        },
      );

      AuditLogger.audit("dispute.response_submitted", {
        actor: "merchant",
        actorType: "MERCHANT",
        disputeId,
        merchantId,
        environment: dispute.environment,
      });

      return { data: updated, message: "Response submitted for review" };
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  // ==================== DISPUTES: ADMIN REVIEW ====================
  async startDisputeReview(disputeId: string, adminId: string) {
    const lockKey = `dispute:review:${disputeId}`;
    const lock = await this.redis.acquireLock(lockKey, 30);
    if (!lock) throw new Error("Dispute is already being updated");

    try {
      const dispute = await this.shardRouter.executeGlobal((db) =>
        db.dispute.findUnique({
          where: { id: disputeId },
          include: { merchant: { select: { userId: true } } },
        }),
      );
      if (!dispute) throw new Error("Dispute not found");

      if (dispute.status !== DisputeStatus.RESPONSE_SUBMITTED) {
        throw new Error(
          `Cannot start review — dispute is currently ${dispute.status}, expected RESPONSE_SUBMITTED`,
        );
      }

      const reviewStartedAt = new Date();

      const updated = await this.shardRouter.executeScoped(
        dispute.merchant.userId,
        async (db) => {
          return db.$transaction(async (tx) => {
            const updatedDispute = await tx.dispute.update({
              where: {
                id: disputeId,
                status: DisputeStatus.RESPONSE_SUBMITTED,
              },
              data: {
                status: DisputeStatus.UNDER_REVIEW,
                reviewStartedAt,
                reviewStartedBy: adminId,
              },
            });

            await this.eventService.recordInTx(tx, {
              transactionId: dispute.transactionId,
              merchantId: dispute.merchantId,
              type: PaymentEventType.DISPUTE_REVIEW_STARTED,
              source: PaymentEventSource.API,
              status: "UNDER_REVIEW",
              metadata: { disputeId, adminId },
            });

            return updatedDispute;
          });
        },
      );

      AuditLogger.audit("dispute.review_started", {
        actor: adminId,
        actorType: "ADMIN",
        disputeId,
        environment: dispute.environment,
      });

      return { data: updated, message: "Dispute moved to review" };
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  async resolveDispute(
    disputeId: string,
    outcome: "MERCHANT_WON" | "CUSTOMER_WON",
    adminId: string,
  ) {
    return this.resolveDisputeInternal(
      { disputeId },
      outcome,
      adminId,
      "ADMIN",
    );
  }

  /** Called from the Stripe webhook on `charge.dispute.closed`. */
  async resolveDisputeFromStripeEvent(stripeDispute: Stripe.Dispute) {
    const outcome = this.mapStripeDisputeOutcome(stripeDispute.status);
    if (!outcome) {
      Logger.info(
        "Stripe dispute updated with a non-terminal status, ignoring",
        { stripeDisputeId: stripeDispute.id, status: stripeDispute.status },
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
    lookup: {
      disputeId?: string;
      stripeDisputeId?: string;
      providerDisputeId?: string;
    },
    outcome: "MERCHANT_WON" | "CUSTOMER_WON",
    actor: string,
    actorType: string,
  ) {
    const dispute = await this.shardRouter.executeGlobal((db) =>
      db.dispute.findFirst({
        where: lookup.disputeId
          ? { id: lookup.disputeId }
          : lookup.stripeDisputeId
            ? { stripeDisputeId: lookup.stripeDisputeId }
            : { providerDisputeId: lookup.providerDisputeId },
        include: {
          merchant: { select: { userId: true } },
          transaction: true,
        },
      }),
    );

    if (!dispute) throw new Error("Dispute not found");

    const lockKey = `dispute:resolve:${dispute.id}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    if (!lock) throw new Error("Dispute resolution in progress");

    try {
      if (TERMINAL_STATUSES.includes(dispute.status)) {
        return {
          data: dispute,
          message: "Dispute already resolved",
          alreadyResolved: true as const,
        };
      }

      if (
        actorType === "ADMIN" &&
        dispute.status !== DisputeStatus.UNDER_REVIEW
      ) {
        throw new Error(
          `Dispute must be UNDER_REVIEW before it can be resolved (currently ${dispute.status}). Start a review first.`,
        );
      }

      const merchantUserId = dispute.merchant.userId;
      const balanceField = this.getBalanceField(dispute.environment);
      const balanceHelper = new BalanceHelper(this.shardRouter);

      const resolvedDispute = await this.shardRouter.executeScoped(
        merchantUserId,
        async (db) => {
          return db.$transaction(async (tx) => {
            const updatedDispute = await tx.dispute.update({
              where: {
                id: dispute.id,
                status: { in: NON_TERMINAL_STATUSES },
              },
              data: { status: outcome, resolvedAt: new Date() },
            });

            await this.eventService.recordInTx(tx, {
              transactionId: dispute.transactionId,
              merchantId: dispute.merchantId,
              type: PaymentEventType.DISPUTE_RESOLVED,
              source:
                actorType === "SYSTEM"
                  ? PaymentEventSource.WEBHOOK
                  : PaymentEventSource.API,
              status: outcome,
              metadata: {
                disputeId: dispute.id,
                amount: Number(dispute.amount),
              },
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

            await tx.outboxEvent.create({
              data: {
                type: "dispute.resolved",
                aggregateId: dispute.id,
                aggregateType: "DISPUTE",
                topic: "disputes.events",
                payload: {
                  disputeId: dispute.id,
                  transactionId: dispute.transactionId,
                  merchantId: dispute.merchantId,
                  outcome,
                  environment: dispute.environment,
                },
              },
            });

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
    status?: DisputeStatus,
  ) {
    const env = pathEnvironment === "live" ? "LIVE" : "TEST";

    return this.shardRouter.executeGlobal(async (db) => {
      return db.dispute.findMany({
        where: {
          merchantId,
          environment: env,
          ...(status ? { status } : {}),
        },
        include: { merchant: true, transaction: true },
        orderBy: { createdAt: "desc" },
      });
    });
  }
}
