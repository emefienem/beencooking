// backend/services/payment/src/risk/risk.service.ts
// /** AI RISK SCORING SERVICE (HEURISTIC V0) */
import { RiskLevel } from "@shared/generated/prisma";
import { RiskHelper } from "./risk.helper";
import { IPReputationService } from "./ipreputation";
import { ShardRouter } from "@shared/database/shard-router";
import { RiskInput, RiskResult } from "./risk.types";

export class RiskScoringService extends RiskHelper {
  private static shardRouter: ShardRouter;

  static initialize(shardRouter: ShardRouter) {
    this.shardRouter = shardRouter;
  }

  public static readonly THRESHOLDS = {
    LOW: 30,
    MEDIUM: 60,
    HIGH: 80,
  };

  private static readonly AMOUNT_THRESHOLDS = {
    SMALL: 100,
    MEDIUM: 500,
    LARGE: 2000,
    VERY_LARGE: 10000,
  };

  // ✅ UPDATED: Now uses paymentActorId for sharding
  static async calculateRiskScore(
    input: RiskInput,
    shardingKey: string // Use paymentActorId or merchantId as sharding key
  ): Promise<RiskResult> {
    if (!this.shardRouter) {
      throw new Error("RiskScoringService not initialized with ShardRouter");
    }

    const rulesTriggered: string[] = [];

    // Calculate component scores
    const amountScore = await this.scoreAmount(input.amount, input.currency);

    // ✅ CHANGED: Use paymentActorId instead of customerId
    const velocityScore = await this.scoreVelocity(
      input.paymentActorId,
      shardingKey
    );

    const deviceScore = await this.scoreDevice(
      input.deviceFingerprint,
      shardingKey
    );

    const ipScore = await this.scoreIP(input.ipAddress, shardingKey);

    const locationScore = await this.scoreLocation(input.country);

    // ✅ NEW: Score based on payment actor's history
    const actorHistoryScore = await this.scoreActorHistory(
      input.paymentActorId,
      shardingKey
    );

    // Calculate weighted overall score with actor history
    const score = Math.round(
      amountScore * 0.2 + // 20% weight on amount
        velocityScore * 0.25 + // 25% on velocity
        deviceScore * 0.15 + // 15% on device
        ipScore * 0.15 + // 15% on IP
        locationScore * 0.1 + // 10% on location
        actorHistoryScore * 0.15 // 15% on actor history (NEW)
    );

    // Determine risk level
    let level: RiskLevel;
    if (score < this.THRESHOLDS.LOW) {
      level = "LOW";
    } else if (score < this.THRESHOLDS.MEDIUM) {
      level = "MEDIUM";
    } else if (score < this.THRESHOLDS.HIGH) {
      level = "HIGH";
    } else {
      level = "BLOCKED";
    }

    // Check rules
    if (amountScore > 80) rulesTriggered.push("LARGE_AMOUNT");
    if (velocityScore > 70) rulesTriggered.push("HIGH_VELOCITY");
    if (deviceScore > 60) rulesTriggered.push("SUSPICIOUS_DEVICE");
    if (ipScore > 70) rulesTriggered.push("SUSPICIOUS_IP");
    if (locationScore > 60) rulesTriggered.push("HIGH_RISK_LOCATION");
    if (actorHistoryScore > 70) rulesTriggered.push("SUSPICIOUS_ACTOR_HISTORY");

    // Determine recommendation
    let recommendation: "approve" | "review" | "decline";
    if (level === "BLOCKED" || score > 90) {
      recommendation = "decline";
    } else if (level === "HIGH" || score > 70) {
      recommendation = "review";
    } else {
      recommendation = "approve";
    }

    // Store risk score using ShardRouter
    await this.shardRouter.executeOnShard(shardingKey, async (db) => {
      return db.riskScore.create({
        data: {
          paymentIntentId: input.paymentIntentId,
          paymentActorId: input.paymentActorId, // CHANGED from customerId
          score,
          level,
          amountScore,
          velocityScore,
          deviceScore,
          ipScore,
          locationScore,
          actorHistoryScore, // NEW
          rulesTriggered,
          ipAddress: input.ipAddress,
          country: input.country,
          deviceFingerprint: input.deviceFingerprint,
        },
      });
    });

    return {
      score,
      level,
      amountScore,
      velocityScore,
      deviceScore,
      ipScore,
      locationScore,
      actorHistoryScore,
      rulesTriggered,
      recommendation,
    };
  }

  private static async scoreAmount(
    amount: number,
    currency: string
  ): Promise<number> {
    const rate = await this.getRate(currency ?? "USD");
    const normalizedAmount = amount / rate;

    if (normalizedAmount < this.AMOUNT_THRESHOLDS.SMALL) return 10;
    if (normalizedAmount < this.AMOUNT_THRESHOLDS.MEDIUM) return 25;
    if (normalizedAmount < this.AMOUNT_THRESHOLDS.LARGE) return 50;
    if (normalizedAmount < this.AMOUNT_THRESHOLDS.VERY_LARGE) return 75;
    return 90;
  }

  // ✅ UPDATED: Score based on PaymentActor velocity
  private static async scoreVelocity(
    paymentActorId?: string,
    shardingKey?: string
  ): Promise<number> {
    if (!paymentActorId || !shardingKey || !this.shardRouter) {
      return 40; // unknown actor = moderate risk
    }

    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // Count recent payment intents for this actor
    const [hourCount, dayCount] = await Promise.all([
      this.shardRouter.executeOnShard(shardingKey, async (db) => {
        return db.paymentIntent.count({
          where: {
            paymentActorId,
            createdAt: { gte: oneHourAgo },
          },
        });
      }),
      this.shardRouter.executeOnShard(shardingKey, async (db) => {
        return db.paymentIntent.count({
          where: {
            paymentActorId,
            createdAt: { gte: oneDayAgo },
          },
        });
      }),
    ]);

    // High velocity = higher risk
    if (hourCount >= 5) return 90; // 5+ attempts in 1 hour
    if (hourCount >= 3) return 70; // 3-4 attempts in 1 hour
    if (dayCount >= 10) return 60; // 10+ attempts in 1 day
    if (dayCount >= 5) return 40;
    return 15; // normal velocity
  }

  // ✅ UPDATED: Score based on device fingerprint (works the same)
  private static async scoreDevice(
    fingerprint?: string,
    shardingKey?: string
  ): Promise<number> {
    if (!fingerprint) return 30;

    if (!shardingKey || !this.shardRouter) return 40;

    // Check if device has been used before
    const device = await this.shardRouter.executeOnShard(
      shardingKey,
      async (db) => {
        return db.device.findFirst({
          where: { fingerprint },
        });
      }
    );

    if (!device) return 40; // new device

    if (device.isTrusted) return 5; // trusted device

    // Check device age
    const deviceAge = Date.now() - device.createdAt.getTime();
    const daysSinceCreated = deviceAge / (1000 * 60 * 60 * 24);

    if (daysSinceCreated < 1) return 50; // very new device
    if (daysSinceCreated < 7) return 30;
    return 15; // established device
  }

  private static async scoreIP(
    ipAddress?: string,
    shardingKey?: string
  ): Promise<number> {
    if (!ipAddress) return 35;

    if (!shardingKey || !this.shardRouter) {
      // Fall back to external IP reputation only
      const rep = await IPReputationService.checkIP(ipAddress);
      if (rep.isVPN || rep.isProxy || rep.isTor) return 80;
      if (rep.isDatacenter) return 60;
      if (rep.abuseConfidence > 50 || rep.fraudScore > 80) return 75;
      return 30;
    }

    // Check if IP has successful payment history
    const previousUse = await this.shardRouter.executeOnShard(
      shardingKey,
      async (db) => {
        return db.transaction.count({
          where: {
            ipAddress,
            status: "SUCCEEDED",
          },
        });
      }
    );

    if (previousUse >= 5) return 10;
    if (previousUse >= 1) return 25;

    // External threat intelligence check
    const rep = await IPReputationService.checkIP(ipAddress);

    if (rep.isVPN || rep.isProxy || rep.isTor) return 80;
    if (rep.isDatacenter) return 60;
    if (rep.abuseConfidence > 50 || rep.fraudScore > 80) return 75;

    return 30;
  }

  private static async scoreLocation(
    country?: string,
    billingCountry?: string,
    cardCountry?: string
  ): Promise<number> {
    if (!country) return 30;

    let score = 10;

    // Country mismatches
    if (billingCountry && country !== billingCountry) score += 20;
    if (cardCountry && country !== cardCountry) score += 25;

    // High-risk countries (adjust based on your risk tolerance)
    const elevatedRiskCountries = ["RU", "UA", "BY"];
    if (elevatedRiskCountries.includes(country)) score += 20;

    return Math.min(score, 90);
  }

  // ✅ NEW: Score based on PaymentActor's historical behavior
  private static async scoreActorHistory(
    paymentActorId?: string,
    shardingKey?: string
  ): Promise<number> {
    if (!paymentActorId || !shardingKey || !this.shardRouter) {
      return 40; // No history = moderate risk
    }

    try {
      const actor = await this.shardRouter.executeOnShard(
        shardingKey,
        async (db) => {
          return db.paymentActor.findUnique({
            where: { id: paymentActorId },
            include: {
              paymentIntents: {
                include: {
                  transaction: true,
                },
                orderBy: { createdAt: "desc" },
                take: 20, // Last 20 payments
              },
            },
          });
        }
      );

      if (!actor) return 40;

      // If actor is blocked, maximum risk
      if (actor.isBlocked) return 100;

      // Use stored risk metrics
      if (actor.transactionCount === 0) {
        return 35; // First time = slightly elevated risk
      }

      // Calculate success rate from recent payments
      const recentPayments = actor.paymentIntents.filter(
        (pi) => pi.transaction
      );
      if (recentPayments.length === 0) return 30;

      const successCount = recentPayments.filter(
        (pi) => pi.transaction?.status === "SUCCEEDED"
      ).length;

      const successRate = successCount / recentPayments.length;

      // Low success rate = higher risk
      if (successRate < 0.3) return 85; // < 30% success
      if (successRate < 0.5) return 60; // < 50% success
      if (successRate < 0.7) return 40; // < 70% success

      // High success rate with established history = low risk
      if (actor.transactionCount >= 10 && successRate > 0.9) {
        return 5; // Trusted actor
      }

      // Use the stored risk score as a baseline
      return Math.min(actor.riskScore, 50);
    } catch (error) {
      return 40; // Error = moderate risk
    }
  }

  // Get risk score for payment intent
  static async getRiskScore(paymentIntentId: string, shardingKey: string) {
    if (!this.shardRouter) {
      throw new Error("RiskScoringService not initialized");
    }

    return await this.shardRouter.executeOnShard(shardingKey, async (db) => {
      return db.riskScore.findUnique({
        where: { paymentIntentId },
      });
    });
  }

  // ✅ NEW: Get PaymentActor risk profile (replaces getCustomerRiskProfile)
  static async getActorRiskProfile(
    paymentActorId: string,
    shardingKey: string
  ) {
    if (!this.shardRouter) {
      throw new Error("RiskScoringService not initialized");
    }

    const [actor, recentScores, paymentIntents] = await Promise.all([
      this.shardRouter.executeOnShard(shardingKey, async (db) => {
        return db.paymentActor.findUnique({
          where: { id: paymentActorId },
        });
      }),
      this.shardRouter.executeOnShard(shardingKey, async (db) => {
        return db.riskScore.findMany({
          where: { paymentActorId },
          orderBy: { createdAt: "desc" },
          take: 10,
        });
      }),
      this.shardRouter.executeOnShard(shardingKey, async (db) => {
        return db.paymentIntent.findMany({
          where: { paymentActorId },
          include: { transaction: true },
          orderBy: { createdAt: "desc" },
          take: 50,
        });
      }),
    ]);

    if (!actor) {
      throw new Error("PaymentActor not found");
    }

    // Calculate statistics
    const avgScore =
      recentScores.length > 0
        ? Math.round(
            recentScores.reduce((sum, s) => sum + s.score, 0) /
              recentScores.length
          )
        : 0;

    const successfulPayments = paymentIntents.filter(
      (pi) => pi.transaction?.status === "SUCCEEDED"
    );

    const successRate =
      paymentIntents.length > 0
        ? successfulPayments.length / paymentIntents.length
        : 0;

    const totalPaid = actor.totalPaid.toNumber();

    return {
      paymentActorId,
      avgRiskScore: avgScore,
      transactionCount: actor.transactionCount,
      successRate: Math.round(successRate * 100),
      totalPaid,
      currentRiskLevel: actor.riskLevel,
      isBlocked: actor.isBlocked,
      blockReason: actor.blockReason,
      firstSeenAt: actor.firstSeenAt,
      lastSeenAt: actor.lastSeenAt,
      recentScores: recentScores.map((s) => ({
        score: s.score,
        level: s.level,
        date: s.createdAt,
      })),
    };
  }

  // ✅ REMOVED: getCustomerRiskProfile (no longer needed)
  // ✅ REMOVED: updateCustomerRiskScore (handled automatically in PaymentActorService)
}

// Export types
export type { RiskInput, RiskResult };
