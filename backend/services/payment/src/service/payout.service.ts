// backend/services/payment/src/payout.service.ts
import crypto from "crypto";
import {
  Environment,
  Currency,
  PayoutStatus,
  PaymentEventSource,
  PaymentEventType,
} from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import { AuditLogger, Logger } from "@shared/logger/logger";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
import Stripe from "stripe";
import { StripeService } from "@shared/domain/payments/stripe.service";
import {
  PayoutGateway,
  SimulatedPayoutGateway,
  StripePayoutGateway,
} from "../gateway/payout.gateway";

export class InsufficientBalanceError extends Error {}
export class PayoutOnboardingIncompleteError extends Error {}

export class PayoutService {
  private readonly liveGateway: PayoutGateway;
  private readonly testGateway: PayoutGateway;
  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
    private kafka: KafkaProducer,
    private stripeService: StripeService,
    private eventService: PaymentEventService,
  ) {
    this.liveGateway = new StripePayoutGateway(this.stripeService);
    this.testGateway = new SimulatedPayoutGateway();
  }

  private getGateway(env: Environment): PayoutGateway {
    return env === "LIVE" ? this.liveGateway : this.testGateway;
  }

  private getBalanceField(env: Environment): "liveBalance" | "testBalance" {
    return env === "LIVE" ? "liveBalance" : "testBalance";
  }

  private payoutLockKey(merchantId: string): string {
    return `merchant:payout:${merchantId}`;
  }

  private async withRenewableLock<T>(
    lockKey: string,
    ttlSeconds: number,
    work: () => Promise<T>,
  ): Promise<T> {
    const lockValue = await this.redis.acquireLock(lockKey, ttlSeconds);
    if (!lockValue) {
      throw new Error(
        "A payout is already in progress for this account. Please try again shortly.",
      );
    }

    const renewIntervalMs = (ttlSeconds * 1000) / 2;
    const renewTimer = setInterval(() => {
      // best-effort renewal; if this fails we still hold the original TTL
      // and releaseLock() below still runs against the same token
      this.redis.acquireLock(lockKey, ttlSeconds).catch(() => {});
    }, renewIntervalMs);

    try {
      return await work();
    } finally {
      clearInterval(renewTimer);
      await this.redis.releaseLock(lockKey, lockValue);
    }
  }

  // -------------------- MONEY HELPERS --------------------
  // we never use Number() for a comparison or arithmetic decision on money.
  // why am i doing this?: Number() is fine only for display/logging after the Decimal math is done.

  private toDecimal(amount: number | string | Decimal): Decimal {
    return amount instanceof Decimal ? amount : new Decimal(amount);
  }

  async initiatePayout(
    userId: string,
    merchantId: string,
    input: { amount: number | string; environment: Environment },
  ) {
    const amount = this.toDecimal(input.amount);
    if (amount.lte(0)) throw new Error("Payout amount must be positive");
    const gateway = this.getGateway(input.environment);

    return this.withRenewableLock(
      this.payoutLockKey(merchantId),
      30,
      async () => {
        return this.shardRouter.executeScoped(userId, async (db) => {
          const merchant = await db.merchant.findUnique({
            where: { id: merchantId },
            select: {
              stripeConnectedAccountId: true,
              stripeTransfersEnabled: true,
              stripePayoutsEnabled: true,
              payoutsHeld: true,
              payoutsHeldReason: true,
              liveCurrency: true,
              testCurrency: true,
              testBalance: true,
              liveBalance: true,
            },
          });
          if (!merchant) throw new Error("Merchant not found");

          if (merchant.payoutsHeld) {
            throw new Error(
              `Payouts are currently held${merchant.payoutsHeldReason ? `: ${merchant.payoutsHeldReason}` : ""}`,
            );
          }

          if (input.environment === "LIVE") {
            if (
              !merchant.stripeConnectedAccountId ||
              !merchant.stripeTransfersEnabled ||
              !merchant.stripePayoutsEnabled
            ) {
              throw new PayoutOnboardingIncompleteError(
                "Merchant has not completed live payout onboarding.",
              );
            }
          }

          const currency =
            input.environment === "LIVE"
              ? merchant.liveCurrency
              : merchant.testCurrency;
          const balanceField = this.getBalanceField(input.environment);
          Logger.info("Payout balance check", {
            merchantId,
            environment: input.environment,
            balanceField,
            requestedAmount: amount.toString(),
            liveBalance: merchant.liveBalance?.toString(),
            testBalance: merchant.testBalance?.toString(),
          });
          const internalPayoutId = crypto.randomUUID();

          const payout = await db.$transaction(async (tx: any) => {
            const decremented = await tx.merchant.updateMany({
              where: { id: merchantId, [balanceField]: { gte: amount } },
              data: { [balanceField]: { decrement: amount } },
            });

            if (decremented.count === 0) {
              throw new InsufficientBalanceError(
                `Payout amount ${amount.toString()} exceeds available balance`,
              );
            }

            const updatedMerchant = await tx.merchant.findUnique({
              where: { id: merchantId },
              select: { [balanceField]: true },
            });
            const balanceAfter = new Decimal(updatedMerchant[balanceField]);

            await tx.balanceLog.create({
              data: {
                merchantId,
                amount: amount.negated(),
                balanceBefore: balanceAfter.plus(amount),
                balanceAfter,
                environment: input.environment,
                reason: `PAYOUT initiated ${internalPayoutId}`,
                createdAt: new Date(),
              },
            });

            const createdPayout = await tx.payout.create({
              data: {
                id: internalPayoutId,
                merchantId,
                amount,
                currency,
                environment: input.environment,
                status: PayoutStatus.PENDING,
                stripeConnectedAccountId: merchant.stripeConnectedAccountId,
              },
            });

            await this.eventService.recordInTx(tx, {
              merchantId,
              type: PaymentEventType.PROVIDER_REQUEST,
              source: PaymentEventSource.GATEWAY,
              provider: "STRIPE",
              message: "payout",
              metadata: {
                payoutId: createdPayout.id,
                amount: amount.toString(),
              },
            });

            return createdPayout;
          });

          if (input.environment === "TEST") {
            await db.payout.update({
              where: { id: internalPayoutId },
              data: {
                status: PayoutStatus.SUCCEEDED,
                completedAt: new Date(),
              },
            });

            AuditLogger.audit("payout.test_simulated", {
              actor: "merchant",
              actorType: "MERCHANT",
              merchantId,
              resource: "payout",
              resourceId: internalPayoutId,
              metadata: {
                amount: amount.toString(),
                environment: "TEST",
              },
            });

            await this.publishPayoutEvent(
              internalPayoutId,
              merchantId,
              amount.toNumber(),
              currency,
              Environment.TEST,
              "succeeded",
            );

            return {
              id: internalPayoutId,
              status: PayoutStatus.SUCCEEDED,
              amount: amount.toString(),
            };
          }

          const connectedAccountId = merchant.stripeConnectedAccountId!;

          // ---- platform balance -> connected account balance ----
          await db.payout.update({
            where: { id: internalPayoutId },
            data: { status: PayoutStatus.TRANSFER_PROCESSING },
          });

          let transferResult;
          try {
            transferResult = await gateway.createTransfer({
              connectedAccountId,
              amount: amount.toNumber(), // Stripe SDK boundary only — Decimal math already done
              currency,
              internalPayoutId,
            });
          } catch (err: any) {
            Logger.error(
              "Payout transfer call raised — leaving for reconciliation",
              {
                payoutId: internalPayoutId,
                error: err.message,
              },
            );
            throw new Error(
              "Payout could not be confirmed with the payment provider. It has been recorded and will be reconciled automatically.",
            );
          }

          if (transferResult.status === "failed") {
            await this.reverseHold(
              db,
              merchantId,
              balanceField,
              amount,
              input.environment,
              internalPayoutId,
              "transfer rejected",
            );
            await db.payout.update({
              where: { id: internalPayoutId },
              data: {
                status: PayoutStatus.FAILED,
                failureReason: transferResult.failureReason,
                completedAt: new Date(),
              },
            });
            throw new Error(
              transferResult.failureReason ??
                "Transfer to connected account failed",
            );
          }

          await db.payout.update({
            where: { id: internalPayoutId },
            data: {
              status: PayoutStatus.TRANSFERRED,
              stripeTransferId: transferResult.stripeTransferId,
              transferCompletedAt: new Date(),
            },
          });

          // ---- connected account balance -> their bank ----
          await db.payout.update({
            where: { id: internalPayoutId },
            data: { status: PayoutStatus.PAYOUT_PROCESSING },
          });

          let payoutResult;
          try {
            payoutResult = await gateway.createConnectedAccountPayout({
              connectedAccountId,
              amount: amount.toNumber(),
              currency,
              internalPayoutId,
            });
          } catch (err: any) {
            Logger.error(
              "Payout provider-payout call raised — leaving for reconciliation",
              {
                payoutId: internalPayoutId,
                error: err.message,
              },
            );
            // Funds already transferred — stay PAYOUT_PROCESSING for the
            // reconciler / eventual webhook, never revert to PENDING or
            // reverse the balance from here.
            throw new Error(
              "Funds reached the merchant's account, but the payout to their bank could not be confirmed immediately. It will be retried automatically.",
            );
          }

          if (payoutResult.status === "failed") {
            const isBalanceUnavailable =
              payoutResult.failureReason
                ?.toLowerCase()
                .includes("insufficient") ||
              payoutResult.failureReason
                ?.toLowerCase()
                .includes("available balance");

            if (isBalanceUnavailable) {
              Logger.info(
                "Payout leg deferred — connected account balance not yet available",
                {
                  payoutId: internalPayoutId,
                  failureReason: payoutResult.failureReason,
                },
              );
              AuditLogger.audit("payout.deferred_pending_balance", {
                actor: "system",
                actorType: "SYSTEM",
                merchantId,
                resource: "payout",
                resourceId: internalPayoutId,
              });
              return {
                id: internalPayoutId,
                status: PayoutStatus.TRANSFERRED,
                amount: amount.toString(),
              };
            }
            await db.payout.update({
              where: { id: internalPayoutId },
              data: {
                status: PayoutStatus.FAILED,
                stripePayoutId: payoutResult.stripePayoutId,
                failureReason: payoutResult.failureReason,
                completedAt: new Date(),
              },
            });
            AuditLogger.audit("payout.failed_funds_stranded_at_provider", {
              actor: "system",
              actorType: "SYSTEM",
              merchantId,
              resource: "payout",
              resourceId: internalPayoutId,
              metadata: {
                note: "Funds are in the connected account's Stripe balance, not EBINUM's ledger. Requires manual retry or Stripe-side reconciliation.",
              },
            });
            throw new Error(
              payoutResult.failureReason ?? "Payout to bank account failed",
            );
          }

          await db.payout.update({
            where: { id: internalPayoutId },
            data: { stripePayoutId: payoutResult.stripePayoutId },
          });

          AuditLogger.audit("payout.initiated", {
            actor: "merchant",
            actorType: "MERCHANT",
            merchantId,
            resource: "payout",
            resourceId: internalPayoutId,
            metadata: {
              amount: amount.toString(),
              status: PayoutStatus.PAYOUT_PROCESSING,
            },
          });

          return {
            id: internalPayoutId,
            status: PayoutStatus.PAYOUT_PROCESSING,
            amount: amount.toString(),
          };
        });
      },
    );
  }

  private async reverseHold(
    db: any,
    merchantId: string,
    balanceField: "liveBalance" | "testBalance",
    amount: Decimal,
    environment: Environment,
    payoutId: string,
    reasonSuffix: string,
  ) {
    await db.$transaction(async (tx: any) => {
      const reversedMerchant = await tx.merchant.update({
        where: { id: merchantId },
        data: { [balanceField]: { increment: amount } },
        select: { [balanceField]: true },
      });
      const balanceAfter = new Decimal(reversedMerchant[balanceField]);
      await tx.balanceLog.create({
        data: {
          merchantId,
          amount,
          balanceBefore: balanceAfter.minus(amount),
          balanceAfter,
          environment,
          reason: `PAYOUT reversed (${reasonSuffix}) ${payoutId}`,
          createdAt: new Date(),
        },
      });
    });
  }

  async finalizePayoutFromWebhook(
    stripeEventId: string,
    stripePayout: Stripe.Payout,
    connectedAccountId: string,
  ) {
    try {
      await this.shardRouter.executeGlobal((db) =>
        db.stripeWebhookEvent.create({
          data: {
            stripeEventId,
            eventType:
              stripePayout.status === "paid" ? "payout.paid" : "payout.failed",
          },
        }),
      );
    } catch (err: any) {
      // unique constraint violation = already processed this exact event
      Logger.info("Duplicate payout webhook event, skipping", {
        stripeEventId,
      });
      return;
    }

    const payout = await this.shardRouter.executeGlobal((db) =>
      db.payout.findUnique({
        where: { stripePayoutId: stripePayout.id },
        include: {
          merchant: {
            select: { id: true, userId: true, stripeConnectedAccountId: true },
          },
        },
      }),
    );
    if (!payout) {
      Logger.warn("payout webhook referenced unknown internal payout", {
        stripePayoutId: stripePayout.id,
      });
      return;
    }

    if (
      payout.stripeConnectedAccountId !== connectedAccountId ||
      payout.merchant.stripeConnectedAccountId !== connectedAccountId
    ) {
      Logger.error(
        "Payout webhook connected-account mismatch — refusing to finalize",
        {
          payoutId: payout.id,
          expected: payout.stripeConnectedAccountId,
          received: connectedAccountId,
        },
      );
      return;
    }

    const nonTerminal: (typeof PayoutStatus)[keyof typeof PayoutStatus][] = [
      "TRANSFERRED",
      "PAYOUT_PROCESSING",
    ] as any;

    if (!nonTerminal.includes(payout.status)) return; // already terminal — idempotent no-op

    const succeeded = stripePayout.status === "paid";
    const finalStatus = succeeded
      ? PayoutStatus.SUCCEEDED
      : PayoutStatus.FAILED;

    const updated = await this.shardRouter.executeScoped(
      payout.merchant.userId,
      (db) =>
        db.payout.updateMany({
          where: { id: payout.id, status: { in: nonTerminal } },
          data: {
            status: finalStatus,
            completedAt: new Date(),
            failureReason: succeeded
              ? null
              : `Payout failed at provider (${stripePayout.failure_code ?? "unknown"})`,
            failureCode: succeeded ? null : (stripePayout.failure_code ?? null),
          },
        }),
    );

    if (updated.count === 0) return; // lost a race to another delivery — fine, idempotent

    AuditLogger.audit("payout.finalized", {
      actor: "stripe_webhook",
      actorType: "SYSTEM",
      merchantId: payout.merchant.id,
      resource: "payout",
      resourceId: payout.id,
      metadata: { status: finalStatus },
    });

    await this.publishPayoutEvent(
      payout.id,
      payout.merchant.id,
      Number(payout.amount),
      payout.currency,
      payout.environment,
      succeeded ? "succeeded" : "failed",
    );
  }

  async getPayouts(
    userId: string,
    merchantId: string,
    pathEnvironment: "test" | "live",
  ) {
    const environment = pathEnvironment === "live" ? "LIVE" : "TEST";
    return this.shardRouter.executeScoped(userId, (db) =>
      db.payout.findMany({
        where: { merchantId, environment },
        orderBy: { initiatedAt: "desc" },
        select: {
          id: true,
          amount: true,
          currency: true,
          status: true,
          failureReason: true,
          initiatedAt: true,
          completedAt: true,
        },
      }),
    );
  }

  private async publishPayoutEvent(
    payoutId: string,
    merchantId: string,
    amount: number,
    currency: Currency,
    environment: Environment,
    outcome: "succeeded" | "failed",
  ) {
    if (!SystemFlagGuard.isWebhooksEnabled() || !this.kafka) return;

    try {
      if (outcome === "succeeded") {
        await this.kafka.publishPayoutSucceeded(
          payoutId,
          merchantId,
          amount,
          currency,
          environment,
        );
      } else {
        await this.kafka.publishPayoutFailed(
          payoutId,
          merchantId,
          amount,
          currency,
          environment,
        );
      }
    } catch (err: any) {
      Logger.error("Failed to publish payout event", {
        error: err.message,
        payoutId,
        outcome,
      });
    }
  }

  // -------------------- RECONCILIATION  --------------------
  /**
   * Finds payouts stuck in a non-terminal state for longer than the given
   * threshold and asks Stripe directly what actually happened, rather than
   * waiting indefinitely for a webhook that may have been lost, delayed,
   * or never sent because the process crashed before the API call
   * completed. Call this from a scheduled job (cron/BullMQ/whatever your
   * infra uses) — e.g. every 2–5 minutes.
   */
  async reconcileStuckPayouts(
    olderThanMinutes = 5,
  ): Promise<{ reconciled: number; stillPending: number }> {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);
    let reconciled = 0;
    let stillPending = 0;

    const stuck = await this.shardRouter.executeGlobal((db) =>
      db.payout.findMany({
        where: {
          status: {
            in: [
              "PENDING",
              "TRANSFER_PROCESSING",
              "TRANSFERRED",
              "PAYOUT_PROCESSING",
            ],
          },
          initiatedAt: { lt: cutoff },
        },
        include: {
          merchant: {
            select: { id: true, userId: true, stripeConnectedAccountId: true },
          },
        },
        take: 100, // batch; re-run picks up the rest
      }),
    );

    if (!stuck) throw new Error("No stuck payouts");
    for (const payout of stuck) {
      try {
        const outcome = await this.reconcileOne(payout);
        if (outcome === "reconciled") reconciled++;
        else stillPending++;
      } catch (err: any) {
        Logger.error("Reconciliation failed for payout", {
          payoutId: payout.id,
          error: err.message,
        });
        stillPending++;
      }
    }

    return { reconciled, stillPending };
  }

  private async reconcileOne(
    payout: any,
  ): Promise<"reconciled" | "still_pending"> {
    const lockKey = `payout:finalize:${payout.id}`;
    const lock = await this.redis.acquireLock(lockKey, 30);
    if (!lock) return "still_pending"; // another process (webhook or reconciler) is already handling it

    try {
      const current = await this.shardRouter.executeGlobal((db) =>
        db.payout.findUnique({ where: { id: payout.id } }),
      );
      if (
        !current ||
        ![
          "PENDING",
          "TRANSFER_PROCESSING",
          "TRANSFERRED",
          "PAYOUT_PROCESSING",
        ].includes(current.status)
      ) {
        return "reconciled";
      }
      const gateway = this.getGateway(current.environment);
      // case a: never confirmed the transfer even happened.
      if (
        ["PENDING", "TRANSFER_PROCESSING"].includes(current.status) &&
        !current.stripeTransferId
      ) {
        const transferStatus = await gateway.lookupTransferByInternalId(
          payout.id,
        );
        if (!transferStatus) return "still_pending"; // genuinely never sent — safe to leave for now, or trigger a retry path here

        await this.shardRouter.executeScoped(payout.merchant.userId, (db) =>
          db.payout.update({
            where: { id: payout.id },
            data: {
              status: PayoutStatus.TRANSFERRED,
              stripeTransferId: transferStatus.id,
              transferCompletedAt: new Date(),
            },
          }),
        );
        return "reconciled";
      }

      // case b: transfer confirmed, but no record of the payout leg.
      if (
        current.status === "TRANSFERRED" ||
        (current.status === "PAYOUT_PROCESSING" && !current.stripePayoutId)
      ) {
        if (!current.stripeConnectedAccountId) {
          return "still_pending";
        }
        const payoutStatus = await gateway.lookupPayoutByInternalId(
          current.stripeConnectedAccountId,
          payout.id,
        );
        if (!payoutStatus) return "still_pending";

        await this.shardRouter.executeScoped(payout.merchant.userId, (db) =>
          db.payout.update({
            where: { id: payout.id },
            data: {
              status: PayoutStatus.PAYOUT_PROCESSING,
              stripePayoutId: payoutStatus.id,
            },
          }),
        );
        // fall through to case c using the status we just fetched
        if (
          payoutStatus.status === "paid" ||
          payoutStatus.status === "failed"
        ) {
          await this.finalizePayoutFromWebhook(
            `reconcile:${payout.id}:${Date.now()}`, // synthetic event id — not a real Stripe event id, so this bypasses the dedupe table intentionally via a unique-per-run value
            payoutStatus as any,
            current.stripeConnectedAccountId,
          );
          return "reconciled";
        }
        return "still_pending";
      }

      // Case C: we have a stripePayoutId already — just ask Stripe for its
      // current status directly rather than waiting on a webhook.
      if (current.stripePayoutId) {
        if (!current.stripeConnectedAccountId) {
          return "still_pending";
        }
        const payoutStatus = await gateway.retrievePayout(
          current.stripeConnectedAccountId,
          current.stripePayoutId,
        );
        if (
          payoutStatus.status === "paid" ||
          payoutStatus.status === "failed"
        ) {
          await this.finalizePayoutFromWebhook(
            `reconcile:${payout.id}:${Date.now()}`,
            payoutStatus as any,
            current.stripeConnectedAccountId,
          );
          return "reconciled";
        }
      }

      await this.shardRouter.executeScoped(payout.merchant.userId, (db) =>
        db.payout.update({
          where: { id: payout.id },
          data: { lastReconciledAt: new Date() },
        }),
      );
      return "still_pending";
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  async retryTransferredPayouts(): Promise<{
    attempted: number;
    succeeded: number;
  }> {
    const pending = await this.shardRouter.executeGlobal((db) =>
      db.payout.findMany({
        where: { status: "TRANSFERRED", environment: "LIVE" },
        include: {
          merchant: {
            select: { id: true, userId: true, stripeConnectedAccountId: true },
          },
        },
        take: 100,
      }),
    );

    if (!pending) throw new Error("No pending payout");
    let attempted = 0;
    let succeeded = 0;

    for (const payout of pending) {
      const lockKey = `payout:finalize:${payout.id}`;
      const lock = await this.redis.acquireLock(lockKey, 30);
      if (!lock) continue;

      try {
        attempted++;
        const gateway = this.getGateway(payout.environment);
        const result = await gateway.createConnectedAccountPayout({
          connectedAccountId: payout.merchant.stripeConnectedAccountId!,
          amount: Number(payout.amount),
          currency: payout.currency,
          internalPayoutId: payout.id,
        });

        if (
          result.status === "paid" ||
          result.status === "in_transit" ||
          result.status === "pending"
        ) {
          await this.shardRouter.executeScoped(payout.merchant.userId, (db) =>
            db.payout.update({
              where: { id: payout.id },
              data: {
                status: PayoutStatus.PAYOUT_PROCESSING,
                stripePayoutId: result.stripePayoutId,
              },
            }),
          );
          succeeded++;
        }
        // still failing on balance-unavailable -> stays TRANSFERRED, retried next run
      } catch (err: any) {
        Logger.error("retryTransferredPayouts attempt failed", {
          payoutId: payout.id,
          error: err.message,
        });
      } finally {
        await this.redis.releaseLock(lockKey, lock);
      }
    }

    return { attempted, succeeded };
  }
}
