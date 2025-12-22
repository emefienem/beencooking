// backend/services/payment/src/service/payment.actor.service.ts
import crypto from "crypto";
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { RiskLevel } from "@shared/generated/prisma";
import { RiskScoringService } from "../risk/risk.service";

interface PaymentActorIdentifiers {
  deviceFingerprint?: string;
  ipAddress?: string;
  bankAccountNumber?: string; // Will be hashed
  senderName?: string; // Will be hashed
  country?: string;
  userAgent?: string;
}

export class PaymentActorService {
  constructor(private shardRouter: ShardRouter) {}

  /**
   * Find or create a PaymentActor based on identity signals.
   * This is the KEY function for anonymous payment handling.
   */
  async findOrCreatePaymentActor(
    identifiers: PaymentActorIdentifiers,
    shardKey?: string
  ): Promise<{ id: string; isNew: boolean }> {
    const {
      deviceFingerprint,
      ipAddress,
      bankAccountNumber,
      senderName,
      country,
      userAgent,
    } = identifiers;

    // Hash sensitive data
    const bankAccountHash = bankAccountNumber
      ? this.hashIdentifier(bankAccountNumber)
      : undefined;
    const senderNameHash = senderName
      ? this.hashIdentifier(senderName.toLowerCase().trim())
      : undefined;

    // Use bankAccountHash as primary sharding key for bank transfers
    // Fall back to deviceFingerprint or IP for card payments
    const key =
      shardKey ||
      bankAccountHash ||
      deviceFingerprint ||
      ipAddress ||
      crypto.randomUUID();

    // Try to find existing actor
    const existingActor = await this.shardRouter.executeOnShard(
      key,
      async (db) => {
        // Priority 1: Match by bank account (strongest signal for bank transfers)
        if (bankAccountHash) {
          const actor = await db.paymentActor.findFirst({
            where: { bankAccountHash },
          });
          if (actor) return actor;
        }

        // Priority 2: Match by device + IP combo (for card payments)
        if (deviceFingerprint && ipAddress) {
          const actor = await db.paymentActor.findFirst({
            where: {
              deviceFingerprint,
              ipAddress,
            },
          });
          if (actor) return actor;
        }

        // Priority 3: Match by device only
        if (deviceFingerprint) {
          const actor = await db.paymentActor.findFirst({
            where: { deviceFingerprint },
            orderBy: { lastSeenAt: "desc" },
          });
          if (actor) return actor;
        }

        return null;
      }
    );

    if (existingActor) {
      // Update last seen
      await this.shardRouter.executeOnShard(key, async (db) => {
        await db.paymentActor.update({
          where: { id: existingActor.id },
          data: { lastSeenAt: new Date() },
        });
      });

      Logger.info("Found existing payment actor", {
        actorId: existingActor.id,
        riskScore: existingActor.riskScore,
      });

      return { id: existingActor.id, isNew: false };
    }

    // Create new actor
    const newActor = await this.shardRouter.executeOnShard(key, async (db) => {
      return db.paymentActor.create({
        data: {
          deviceFingerprint,
          ipAddress,
          bankAccountHash,
          senderNameHash,
          country,
          userAgent,
          firstSeenAt: new Date(),
          lastSeenAt: new Date(),
        },
      });
    });

    Logger.info("Created new payment actor", {
      actorId: newActor.id,
      hasBankAccount: !!bankAccountHash,
      hasDevice: !!deviceFingerprint,
    });

    return { id: newActor.id, isNew: true };
  }

  /**
   * Update actor's risk metrics after a transaction
   */
  async updateActorMetrics(
    merchantUserId: string,
    actorId: string,
    amount: number,
    riskScore: number,
    success: boolean
  ): Promise<void> {
    await this.shardRouter.executeOnShard(merchantUserId, async (db) => {
      const actor = await db.paymentActor.findUnique({
        where: { id: actorId },
      });

      if (!actor) {
        Logger.warn("Payment actor not found for metrics update", { actorId });
        return;
      }

      const newTotalPaid = success
        ? actor.totalPaid.toNumber() + amount
        : actor.totalPaid.toNumber();

      const newCount = success
        ? actor.transactionCount + 1
        : actor.transactionCount;

      // Simple running average for risk score
      const newRiskScore =
        actor.transactionCount === 0
          ? riskScore
          : Math.round(
              (actor.riskScore * actor.transactionCount + riskScore) /
                (actor.transactionCount + 1)
            );

      // determine risk level
      let riskLevel: RiskLevel;
      if (newRiskScore < RiskScoringService.THRESHOLDS.LOW) riskLevel = "LOW";
      else if (newRiskScore < RiskScoringService.THRESHOLDS.MEDIUM)
        riskLevel = "MEDIUM";
      else if (newRiskScore < RiskScoringService.THRESHOLDS.HIGH)
        riskLevel = "HIGH";
      else riskLevel = "BLOCKED";

      await db.paymentActor.update({
        where: { id: actorId },
        data: {
          totalPaid: newTotalPaid,
          transactionCount: newCount,
          riskScore: newRiskScore,
          riskLevel,
          lastSeenAt: new Date(),
        },
      });

      Logger.info("Updated payment actor metrics", {
        actorId,
        newRiskScore,
        riskLevel,
        transactionCount: newCount,
      });
    });
  }

  /**
   * Block a payment actor (e.g., after fraud detection)
   */
  async blockActor(actorId: string, reason: string): Promise<void> {
    await this.shardRouter.executeOnShard(actorId, async (db) => {
      await db.paymentActor.update({
        where: { id: actorId },
        data: {
          isBlocked: true,
          blockReason: reason,
          riskLevel: "BLOCKED",
        },
      });
    });

    Logger.warn("Blocked payment actor", { actorId, reason });
  }

  /**
   * Get actor's payment history for risk analysis
   */
  async getActorHistory(actorId: string) {
    return this.shardRouter.executeOnShard(actorId, async (db) => {
      const actor = await db.paymentActor.findUnique({
        where: { id: actorId },
        include: {
          paymentIntents: {
            orderBy: { createdAt: "desc" },
            take: 10,
          },
        },
      });

      return actor;
    });
  }

  /**
   * Hash identifier (bank account, name) consistently
   */
  private hashIdentifier(value: string): string {
    return crypto.createHash("sha256").update(value).digest("hex");
  }
}
