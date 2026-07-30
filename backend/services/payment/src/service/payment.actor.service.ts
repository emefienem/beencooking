// backend/services/payment/src/service/payment.actor.service.ts
import crypto from "crypto";
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { RiskLevel } from "@shared/generated/prisma";
import { RiskScoringService } from "../risk/risk.service";
import { CacheService } from "@shared/database/cache-service";
import { RedisClient } from "@shared/database/redis";

interface PaymentActorIdentifiers {
  deviceFingerprint?: string;
  ipAddress?: string;
  bankAccountNumber?: string;
  senderName?: string;
  country?: string;
  userAgent?: string;
}

interface ActorMetricsUpdate {
  ipEnriched?: boolean;
  deviceFingerprint?: string;
  ipAddress?: string;
  country?: string;
  userAgent?: string;
  [key: string]: any;
}

export class PaymentActorService {
  private cacheService: CacheService;

  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
  ) {
    this.cacheService = new CacheService(redis, shardRouter);
  }

  /**
   * Find or create a PaymentActor with caching
   */
  async findOrCreatePaymentActor(
    identifiers: PaymentActorIdentifiers,
    shardKey?: string,
  ): Promise<{ id: string; isNew: boolean }> {
    const {
      deviceFingerprint,
      ipAddress,
      bankAccountNumber,
      senderName,
      country,
      userAgent,
    } = identifiers;

    // hash sensitive data
    const bankAccountHash = bankAccountNumber
      ? this.hashIdentifier(bankAccountNumber)
      : undefined;
    const senderNameHash = senderName
      ? this.hashIdentifier(senderName.toLowerCase().trim())
      : undefined;

    const key =
      shardKey ||
      bankAccountHash ||
      deviceFingerprint ||
      ipAddress ||
      crypto.randomUUID();

    // try cache first
    if (this.cacheService) {
      const cached = await this.cacheService.getActor(
        {
          bankAccountHash,
          deviceFingerprint,
          ipAddress,
        },
        key,
      );

      if (cached) {
        // update last seen asynchronously (fire and forget)
        this.updateActorLastSeen(key, cached.id).catch((err) => {
          Logger.warn("Failed to update actor last seen", {
            actorId: cached.id,
            error: err.message,
          });
        });

        return { id: cached.id, isNew: false };
      }
    }

    // cache miss - query database
    const existingActor = await this.shardRouter.executeScoped(
      key,
      async (db) => {
        // bank account has highest priority
        if (bankAccountHash) {
          const actor = await db.paymentActor.findFirst({
            where: { bankAccountHash },
          });

          if (actor) return actor;
        }

        // device + IP
        if (deviceFingerprint && ipAddress) {
          const actor = await db.paymentActor.findFirst({
            where: {
              deviceFingerprint,
              ipAddress,
            },
          });

          if (actor) return actor;
        }

        // device only
        if (deviceFingerprint) {
          const actor = await db.paymentActor.findFirst({
            where: {
              deviceFingerprint,
            },
            orderBy: {
              lastSeenAt: "desc",
            },
          });

          if (actor) return actor;
        }

        return null;
      },
    );

    if (existingActor) {
      // Update cache with found actor
      if (this.cacheService) {
        await this.cacheService.cacheActor(existingActor, {
          bankAccountHash,
          deviceFingerprint,
          ipAddress,
        });
      }

      // update last seen asynchronously
      this.updateActorLastSeen(key, existingActor.id).catch((err) => {
        Logger.warn("Failed to update actor last seen", {
          actorId: existingActor.id,
          error: err.message,
        });
      });

      // update other identifiers asynchronously
      this.updateActorIdentifiers(key, existingActor.id, {
        deviceFingerprint,
        ipAddress,
        country,
        userAgent,
        bankAccountHash,
        senderNameHash,
      }).catch((err) => {
        Logger.warn("Failed to update actor identifiers", {
          actorId: existingActor.id,
          error: err.message,
        });
      });

      Logger.info("Found existing payment actor", {
        actorId: existingActor.id,
        riskScore: existingActor.riskScore,
      });

      return { id: existingActor.id, isNew: false };
    }

    // create new actor
    const newActor = await this.shardRouter.executeScoped(key, async (db) => {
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

    // cache the new actor
    if (this.cacheService) {
      await this.cacheService.cacheActor(newActor, {
        bankAccountHash,
        deviceFingerprint,
        ipAddress,
      });
    }

    Logger.info("Created new payment actor", {
      actorId: newActor.id,
      hasBankAccount: !!bankAccountHash,
      hasDevice: !!deviceFingerprint,
    });

    return { id: newActor.id, isNew: true };
  }

  /**
   * Update actor last seen asynchronously (fire and forget)
   */
  private async updateActorLastSeen(
    shardingKey: string,
    actorId: string,
  ): Promise<void> {
    await this.shardRouter.executeScoped(shardingKey, async (db) => {
      await db.paymentActor.update({
        where: { id: actorId },
        data: { lastSeenAt: new Date() },
      });
    });
  }

  /**
   * Update actor identifiers asynchronously
   */
  private async updateActorIdentifiers(
    shardingKey: string,
    actorId: string,
    updates: {
      deviceFingerprint?: string;
      ipAddress?: string;
      country?: string;
      userAgent?: string;
      bankAccountHash?: string;
      senderNameHash?: string;
    },
  ): Promise<void> {
    const updateData: any = {};

    if (updates.deviceFingerprint)
      updateData.deviceFingerprint = updates.deviceFingerprint;
    if (updates.ipAddress) updateData.ipAddress = updates.ipAddress;
    if (updates.country) updateData.country = updates.country;
    if (updates.userAgent) updateData.userAgent = updates.userAgent;
    if (updates.bankAccountHash)
      updateData.bankAccountHash = updates.bankAccountHash;
    if (updates.senderNameHash)
      updateData.senderNameHash = updates.senderNameHash;

    if (Object.keys(updateData).length === 0) return;

    await this.shardRouter.executeScoped(shardingKey, async (db) => {
      await db.paymentActor.update({
        where: { id: actorId },
        data: updateData,
      });
    });
  }

  /**
   * Update actor's risk metrics after a transaction
   * Now supports additional metadata updates
   */
  async updateActorMetrics(
    merchantUserId: string,
    actorId: string,
    amount: number,
    riskScore: number,
    success: boolean,
    additionalMetrics?: ActorMetricsUpdate,
  ): Promise<void> {
    await this.shardRouter.executeScoped(merchantUserId, async (db) => {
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

      // simple running average for risk score
      const newRiskScore =
        actor.transactionCount === 0
          ? riskScore
          : Math.round(
              (actor.riskScore * actor.transactionCount + riskScore) /
                (actor.transactionCount + 1),
            );

      // determine risk level
      let riskLevel: RiskLevel;
      if (newRiskScore < RiskScoringService.THRESHOLDS.LOW) riskLevel = "LOW";
      else if (newRiskScore < RiskScoringService.THRESHOLDS.MEDIUM)
        riskLevel = "MEDIUM";
      else if (newRiskScore < RiskScoringService.THRESHOLDS.HIGH)
        riskLevel = "HIGH";
      else riskLevel = "BLOCKED";

      // Build update data with metrics
      const updateData: any = {
        totalPaid: newTotalPaid,
        transactionCount: newCount,
        riskScore: newRiskScore,
        riskLevel,
        lastSeenAt: new Date(),
      };

      // Add additional metrics if provided
      if (additionalMetrics) {
        if (additionalMetrics.lastEnrichedAt) {
        }

        const allowedFields = [
          "deviceFingerprint",
          "ipAddress",
          "country",
          "userAgent",
          "bankAccountHash",
          "senderNameHash",
        ];

        for (const [key, value] of Object.entries(additionalMetrics)) {
          if (
            allowedFields.includes(key) &&
            value !== undefined &&
            value !== null
          ) {
            updateData[key] = value;
          }
        }
      }

      await db.paymentActor.update({
        where: { id: actorId },
        data: updateData,
      });

      // Invalidate cache
      if (this.cacheService) {
        await this.cacheService.invalidateActorCache(actorId);
      }

      Logger.info("Updated payment actor metrics", {
        actorId,
        newRiskScore,
        riskLevel,
        transactionCount: newCount,
      });
    });
  }

  /**
   * Update actor with enrichment data (IP reputation, geolocation, etc.)
   */
  async enrichActor(
    merchantUserId: string,
    actorId: string,
    enrichmentData: {
      ipAddress?: string;
      country?: string;
      deviceFingerprint?: string;
      userAgent?: string;
      riskScore?: number;
      riskLevel?: RiskLevel;
      metadata?: Record<string, any>;
    },
  ): Promise<void> {
    await this.shardRouter.executeScoped(merchantUserId, async (db) => {
      const actor = await db.paymentActor.findUnique({
        where: { id: actorId },
      });

      if (!actor) {
        Logger.warn("Payment actor not found for enrichment", { actorId });
        return;
      }

      const updateData: any = {
        lastSeenAt: new Date(),
      };

      if (enrichmentData.ipAddress)
        updateData.ipAddress = enrichmentData.ipAddress;
      if (enrichmentData.country) updateData.country = enrichmentData.country;
      if (enrichmentData.deviceFingerprint)
        updateData.deviceFingerprint = enrichmentData.deviceFingerprint;
      if (enrichmentData.userAgent)
        updateData.userAgent = enrichmentData.userAgent;

      if (
        enrichmentData.riskScore !== undefined &&
        enrichmentData.riskScore !== actor.riskScore
      ) {
        updateData.riskScore = enrichmentData.riskScore;
        if (enrichmentData.riskLevel) {
          updateData.riskLevel = enrichmentData.riskLevel;
        }
      }

      await db.paymentActor.update({
        where: { id: actorId },
        data: updateData,
      });

      // Invalidate cache
      if (this.cacheService) {
        await this.cacheService.invalidateActorCache(actorId);
      }

      Logger.info("Enriched payment actor", {
        actorId,
        updates: Object.keys(updateData).filter((k) => k !== "lastSeenAt"),
      });
    });
  }

  /**
   * Update actor's device association confidence
   */
  // async updateDeviceConfidence(
  //   merchantUserId: string,
  //   actorId: string,
  //   deviceFingerprint: string,
  //   confidence: number,
  // ): Promise<void> {
  //   await this.shardRouter.executeScoped(merchantUserId, async (db) => {
  //     const device = await db.actorDevice.findUnique({
  //       where: { fingerprint: deviceFingerprint },
  //     });

  //     if (!device) {
  //       Logger.warn("Device not found for confidence update", {
  //         actorId,
  //         deviceFingerprint,
  //       });
  //       return;
  //     }

  //     await db.paymentActorDevice.updateMany({
  //       where: {
  //         paymentActorId: actorId,
  //         actorDeviceId: device.id,
  //       },
  //       data: {
  //         confidence: Math.min(confidence, 1.0),
  //         updatedAt: new Date(),
  //       },
  //     });

  //     Logger.info("Updated device confidence", {
  //       actorId,
  //       deviceFingerprint,
  //       confidence,
  //     });
  //   });
  // }

  /** block a payment actor */
  async blockActor(actorId: string, reason: string): Promise<void> {
    await this.shardRouter.executeScoped(actorId, async (db) => {
      await db.paymentActor.update({
        where: { id: actorId },
        data: {
          isBlocked: true,
          blockReason: reason,
          riskLevel: "BLOCKED",
        },
      });
    });

    if (this.cacheService) {
      await this.cacheService.invalidateActorCache(actorId);
    }

    Logger.warn("Blocked payment actor", { actorId, reason });
  }

  /** unblock a payment actor */
  async unblockActor(actorId: string, reason?: string): Promise<void> {
    await this.shardRouter.executeScoped(actorId, async (db) => {
      await db.paymentActor.update({
        where: { id: actorId },
        data: {
          isBlocked: false,
          blockReason: reason || null,
          riskLevel: "MEDIUM",
        },
      });
    });

    if (this.cacheService) {
      await this.cacheService.invalidateActorCache(actorId);
    }

    Logger.info("Unblocked payment actor", { actorId, reason });
  }

  /** get actor's payment history for risk analysis */
  async getActorHistory(actorId: string) {
    return this.shardRouter.executeScoped(actorId, async (db) => {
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

  /** get actor's risk summary */
  async getActorRiskSummary(actorId: string) {
    return this.shardRouter.executeScoped(actorId, async (db) => {
      const actor = await db.paymentActor.findUnique({
        where: { id: actorId },
        select: {
          id: true,
          riskScore: true,
          riskLevel: true,
          transactionCount: true,
          totalPaid: true,
          isBlocked: true,
          blockReason: true,
          firstSeenAt: true,
          lastSeenAt: true,
        },
      });

      return actor;
    });
  }

  /** hash identifier (bank account, name) consistently */
  private hashIdentifier(value: string): string {
    return crypto.createHash("sha256").update(value).digest("hex");
  }
}
