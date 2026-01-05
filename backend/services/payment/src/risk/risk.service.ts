// // backend/services/payment/src/risk/risk.service.ts
// // /** AI RISK SCORING SERVICE (HEURISTIC V0) */
// import { RiskLevel } from "@shared/generated/prisma";
// import { RiskHelper } from "./risk.helper";
// import { IPReputationService } from "./ipreputation";
// import { ShardRouter } from "@shared/database/shard-router";
// import { RiskInput, RiskResult } from "./risk.types";

// backend/services/payment/src/risk/risk.service.ts
import { Currency, RiskLevel } from "@shared/generated/prisma";
import { RiskHelper } from "./risk.helper";
import { IPReputationService } from "./ipreputation";
import { ShardRouter } from "@shared/database/shard-router";
import { SupportedCountry } from "@shared/domain/country/country.config";
import { RiskInput, RiskResult, RiskSignal } from "./risk.types";

// ==================== TYPES ====================

// ==================== RISK SCORING SERVICE ====================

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

  private static readonly WEIGHTS = {
    AMOUNT: 0.2,
    VELOCITY: 0.25,
    DEVICE: 0.15,
    IP: 0.15,
    LOCATION: 0.1,
    ACTOR_HISTORY: 0.15,
  };

  // ==================== MAIN SCORING FUNCTION ====================
  static async calculateRiskScore(
    input: RiskInput,
    shardingKey: string
  ): Promise<RiskResult> {
    if (!this.shardRouter) {
      throw new Error("RiskScoringService not initialized with ShardRouter");
    }

    const signals: RiskSignal[] = [];

    // Calculate all component scores with explanations
    const amountSignals = await this.scoreAmountWithExplanation(
      input.amount,
      input.currency,
      input.paymentActorId,
      shardingKey
    );
    signals.push(...amountSignals);

    const velocitySignals = await this.scoreVelocityWithExplanation(
      input.paymentActorId,
      shardingKey
    );
    signals.push(...velocitySignals);

    const deviceSignals = await this.scoreDeviceWithExplanation(
      input.deviceFingerprint,
      shardingKey
    );
    signals.push(...deviceSignals);

    const ipSignals = await this.scoreIPWithExplanation(
      input.ipAddress,
      shardingKey
    );
    signals.push(...ipSignals);

    const locationSignals = await this.scoreLocationWithExplanation(
      input.country,
      input.merchantCountry
    );
    signals.push(...locationSignals);

    const actorSignals = await this.scoreActorHistoryWithExplanation(
      input.paymentActorId,
      shardingKey
    );
    signals.push(...actorSignals);

    // Calculate weighted total score
    const score = Math.round(
      signals.reduce((total, signal) => {
        return total + signal.score * signal.weight;
      }, 0)
    );

    // Determine risk level
    let level: RiskLevel;
    if (score < this.THRESHOLDS.LOW) level = "LOW";
    else if (score < this.THRESHOLDS.MEDIUM) level = "MEDIUM";
    else if (score < this.THRESHOLDS.HIGH) level = "HIGH";
    else level = "BLOCKED";

    // Determine recommendation
    let recommendation: "APPROVE" | "REVIEW" | "DECLINE";
    if (level === "BLOCKED" || score > 90) recommendation = "DECLINE";
    else if (level === "HIGH" || score > 70) recommendation = "REVIEW";
    else recommendation = "APPROVE";

    // Summarize signals
    const summary = {
      total_signals: signals.length,
      critical_signals: signals.filter((s) => s.severity === "critical").length,
      high_signals: signals.filter((s) => s.severity === "high").length,
    };

    // Sort signals by severity and score
    const sortedSignals = signals.sort((a, b) => {
      const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      if (severityOrder[a.severity] !== severityOrder[b.severity]) {
        return severityOrder[a.severity] - severityOrder[b.severity];
      }
      return b.score - a.score;
    });

    // Store risk score with signals in database
    const rulesTriggered = sortedSignals
      .filter((s) => s.severity === "high" || s.severity === "critical")
      .map((s) => s.factor.toUpperCase());

    await this.shardRouter.executeScoped(shardingKey, async (db) => {
      return db.riskScore.create({
        data: {
          paymentIntentId: input.paymentIntentId,
          paymentActorId: input.paymentActorId,
          score,
          level,
          // Store individual component scores for backward compatibility
          amountScore: Math.round(
            amountSignals.reduce((sum, s) => sum + s.score, 0)
          ),
          velocityScore: Math.round(
            velocitySignals.reduce((sum, s) => sum + s.score, 0)
          ),
          deviceScore: Math.round(
            deviceSignals.reduce((sum, s) => sum + s.score, 0)
          ),
          ipScore: Math.round(ipSignals.reduce((sum, s) => sum + s.score, 0)),
          locationScore: Math.round(
            locationSignals.reduce((sum, s) => sum + s.score, 0)
          ),
          actorHistoryScore: Math.round(
            actorSignals.reduce((sum, s) => sum + s.score, 0)
          ),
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
      recommendation,
      signals: sortedSignals,
      summary,
    };
  }

  // ==================== AMOUNT RISK WITH EXPLANATION ====================
  private static async scoreAmountWithExplanation(
    amount: number,
    currency: Currency,
    paymentActorId?: string,
    shardingKey?: string
  ): Promise<RiskSignal[]> {
    const signals: RiskSignal[] = [];
    const rate = await this.getRate(currency);
    const normalizedAmount = amount / rate;

    // Base amount risk
    if (normalizedAmount >= 10000) {
      signals.push({
        factor: "large_amount",
        weight: this.WEIGHTS.AMOUNT,
        score: 90,
        description: `Transaction amount €${normalizedAmount.toFixed(
          2
        )} is very large`,
        severity: "critical",
      });
    } else if (normalizedAmount >= 2000) {
      signals.push({
        factor: "elevated_amount",
        weight: this.WEIGHTS.AMOUNT,
        score: 75,
        description: `Transaction amount €${normalizedAmount.toFixed(
          2
        )} is elevated`,
        severity: "high",
      });
    } else if (normalizedAmount >= 500) {
      signals.push({
        factor: "moderate_amount",
        weight: this.WEIGHTS.AMOUNT,
        score: 50,
        description: `Transaction amount €${normalizedAmount.toFixed(
          2
        )} is moderate`,
        severity: "medium",
      });
    } else {
      signals.push({
        factor: "normal_amount",
        weight: this.WEIGHTS.AMOUNT,
        score: 10,
        description: `Transaction amount €${normalizedAmount.toFixed(
          2
        )} is within normal range`,
        severity: "low",
      });
    }

    // Check for amount spike compared to actor's history
    if (paymentActorId && shardingKey && this.shardRouter) {
      const actor = await this.shardRouter.executeScoped(
        shardingKey,
        async (db) => {
          return db.paymentActor.findUnique({
            where: { id: paymentActorId },
            include: {
              paymentIntents: {
                where: { status: "SUCCEEDED" },
                take: 10,
                orderBy: { createdAt: "desc" },
              },
            },
          });
        }
      );

      if (actor && actor.paymentIntents.length > 0) {
        const avgPastAmount =
          actor.paymentIntents.reduce((sum, pi) => sum + Number(pi.amount), 0) /
          actor.paymentIntents.length;

        const spike = amount / avgPastAmount;

        if (spike > 5) {
          signals.push({
            factor: "amount_spike_extreme",
            weight: this.WEIGHTS.AMOUNT * 0.5,
            score: 85,
            description: `Amount is ${spike.toFixed(
              1
            )}x higher than user's average (€${avgPastAmount.toFixed(2)})`,
            severity: "critical",
          });
        } else if (spike > 3) {
          signals.push({
            factor: "amount_spike_high",
            weight: this.WEIGHTS.AMOUNT * 0.3,
            score: 60,
            description: `Amount is ${spike.toFixed(
              1
            )}x higher than user's average (€${avgPastAmount.toFixed(2)})`,
            severity: "high",
          });
        }
      }
    }

    return signals;
  }

  // ==================== VELOCITY RISK WITH EXPLANATION ====================
  private static async scoreVelocityWithExplanation(
    paymentActorId?: string,
    shardingKey?: string
  ): Promise<RiskSignal[]> {
    const signals: RiskSignal[] = [];

    if (!paymentActorId || !shardingKey || !this.shardRouter) {
      signals.push({
        factor: "unknown_actor",
        weight: this.WEIGHTS.VELOCITY,
        score: 40,
        description: "First time user - no payment history",
        severity: "medium",
      });
      return signals;
    }

    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [hourCount, dayCount] = await Promise.all([
      this.shardRouter.executeScoped(shardingKey, async (db) => {
        return db.paymentIntent.count({
          where: { paymentActorId, createdAt: { gte: oneHourAgo } },
        });
      }),
      this.shardRouter.executeScoped(shardingKey, async (db) => {
        return db.paymentIntent.count({
          where: { paymentActorId, createdAt: { gte: oneDayAgo } },
        });
      }),
    ]);

    if (hourCount >= 5) {
      signals.push({
        factor: "high_velocity_hour",
        weight: this.WEIGHTS.VELOCITY,
        score: 90,
        description: `${hourCount} payment attempts in the last hour`,
        severity: "critical",
      });
    } else if (hourCount >= 3) {
      signals.push({
        factor: "elevated_velocity_hour",
        weight: this.WEIGHTS.VELOCITY,
        score: 70,
        description: `${hourCount} payment attempts in the last hour`,
        severity: "high",
      });
    }

    if (dayCount >= 10) {
      signals.push({
        factor: "high_velocity_day",
        weight: this.WEIGHTS.VELOCITY * 0.5,
        score: 60,
        description: `${dayCount} payment attempts in the last 24 hours`,
        severity: "high",
      });
    } else if (dayCount >= 5) {
      signals.push({
        factor: "moderate_velocity_day",
        weight: this.WEIGHTS.VELOCITY * 0.3,
        score: 40,
        description: `${dayCount} payment attempts in the last 24 hours`,
        severity: "medium",
      });
    }

    if (signals.length === 0) {
      signals.push({
        factor: "normal_velocity",
        weight: this.WEIGHTS.VELOCITY,
        score: 15,
        description: "Payment frequency is within normal range",
        severity: "low",
      });
    }

    return signals;
  }

  // ==================== DEVICE RISK WITH EXPLANATION ====================
  private static async scoreDeviceWithExplanation(
    fingerprint?: string,
    shardingKey?: string
  ): Promise<RiskSignal[]> {
    const signals: RiskSignal[] = [];

    if (!fingerprint) {
      signals.push({
        factor: "no_device_fingerprint",
        weight: this.WEIGHTS.DEVICE,
        score: 30,
        description: "No device fingerprint provided",
        severity: "medium",
      });
      return signals;
    }

    if (!shardingKey || !this.shardRouter) {
      signals.push({
        factor: "unverified_device",
        weight: this.WEIGHTS.DEVICE,
        score: 40,
        description: "Device not verified",
        severity: "medium",
      });
      return signals;
    }

    const device = await this.shardRouter.executeScoped(
      shardingKey,
      async (db) => {
        return db.device.findFirst({ where: { fingerprint } });
      }
    );

    if (!device) {
      signals.push({
        factor: "new_device",
        weight: this.WEIGHTS.DEVICE,
        score: 40,
        description: "Device not seen before - first use",
        severity: "medium",
      });
      return signals;
    }

    if (device.isTrusted) {
      signals.push({
        factor: "trusted_device",
        weight: this.WEIGHTS.DEVICE,
        score: 5,
        description: "Device is verified and trusted",
        severity: "low",
      });
      return signals;
    }

    const deviceAge = Date.now() - device.createdAt.getTime();
    const daysSinceCreated = deviceAge / (1000 * 60 * 60 * 24);

    if (daysSinceCreated < 1) {
      signals.push({
        factor: "very_new_device",
        weight: this.WEIGHTS.DEVICE,
        score: 50,
        description: "Device created less than 24 hours ago",
        severity: "high",
      });
    } else if (daysSinceCreated < 7) {
      signals.push({
        factor: "recent_device",
        weight: this.WEIGHTS.DEVICE,
        score: 30,
        description: `Device is ${Math.floor(daysSinceCreated)} days old`,
        severity: "medium",
      });
    } else {
      signals.push({
        factor: "established_device",
        weight: this.WEIGHTS.DEVICE,
        score: 15,
        description: `Device is ${Math.floor(daysSinceCreated)} days old`,
        severity: "low",
      });
    }

    return signals;
  }

  // ==================== IP RISK WITH EXPLANATION ====================
  private static async scoreIPWithExplanation(
    ipAddress?: string,
    shardingKey?: string
  ): Promise<RiskSignal[]> {
    const signals: RiskSignal[] = [];

    if (!ipAddress) {
      signals.push({
        factor: "no_ip_address",
        weight: this.WEIGHTS.IP,
        score: 35,
        description: "No IP address provided",
        severity: "medium",
      });
      return signals;
    }

    // Check external reputation
    const rep = await IPReputationService.checkIP(ipAddress);

    if (rep.isTor) {
      signals.push({
        factor: "tor_network",
        weight: this.WEIGHTS.IP,
        score: 95,
        description: "Connection through Tor network detected",
        severity: "critical",
      });
    } else if (rep.isVPN || rep.isProxy) {
      signals.push({
        factor: "vpn_proxy",
        weight: this.WEIGHTS.IP,
        score: 80,
        description: "VPN or proxy connection detected",
        severity: "critical",
      });
    } else if (rep.isDatacenter) {
      signals.push({
        factor: "datacenter_ip",
        weight: this.WEIGHTS.IP,
        score: 60,
        description: "IP belongs to datacenter, not residential",
        severity: "high",
      });
    }

    if (rep.fraudScore > 80) {
      signals.push({
        factor: "high_fraud_score",
        weight: this.WEIGHTS.IP * 0.5,
        score: 75,
        description: `IP has high fraud score: ${rep.fraudScore}/100`,
        severity: "critical",
      });
    } else if (rep.abuseConfidence > 50) {
      signals.push({
        factor: "abuse_reports",
        weight: this.WEIGHTS.IP * 0.3,
        score: 60,
        description: `IP has ${rep.abuseConfidence}% abuse confidence`,
        severity: "high",
      });
    }

    // Check historical success from this IP
    if (shardingKey && this.shardRouter) {
      const successCount = await this.shardRouter.executeScoped(
        shardingKey,
        async (db) => {
          return db.transaction.count({
            where: { ipAddress, status: "SUCCEEDED" },
          });
        }
      );

      if (successCount >= 5) {
        signals.push({
          factor: "known_good_ip",
          weight: this.WEIGHTS.IP * 0.3,
          score: 10,
          description: `IP has ${successCount} successful payments`,
          severity: "low",
        });
      } else if (successCount >= 1) {
        signals.push({
          factor: "some_history",
          weight: this.WEIGHTS.IP * 0.2,
          score: 25,
          description: `IP has ${successCount} successful payment(s)`,
          severity: "low",
        });
      }
    }

    if (signals.length === 0) {
      signals.push({
        factor: "clean_ip",
        weight: this.WEIGHTS.IP,
        score: 30,
        description: "IP address appears clean, no history",
        severity: "low",
      });
    }

    return signals;
  }

  // ==================== LOCATION RISK WITH EXPLANATION ====================
  private static async scoreLocationWithExplanation(
    customerCountry?: SupportedCountry,
    merchantCountry?: SupportedCountry
  ): Promise<RiskSignal[]> {
    const signals: RiskSignal[] = [];

    if (!customerCountry) {
      signals.push({
        factor: "unknown_location",
        weight: this.WEIGHTS.LOCATION,
        score: 30,
        description: "Customer location unknown",
        severity: "medium",
      });
      return signals;
    }

    // Country mismatch
    if (merchantCountry && customerCountry !== merchantCountry) {
      signals.push({
        factor: "country_mismatch",
        weight: this.WEIGHTS.LOCATION,
        score: 30,
        description: `Customer in ${customerCountry}, merchant in ${merchantCountry}`,
        severity: "medium",
      });
    }

    // High-risk countries (adjust based on your data)
    const elevatedRiskCountries = ["RU", "UA", "BY"];
    if (elevatedRiskCountries.includes(customerCountry)) {
      signals.push({
        factor: "elevated_risk_country",
        weight: this.WEIGHTS.LOCATION * 0.5,
        score: 50,
        description: `Transaction from elevated-risk country: ${customerCountry}`,
        severity: "high",
      });
    }

    if (signals.length === 0) {
      signals.push({
        factor: "normal_location",
        weight: this.WEIGHTS.LOCATION,
        score: 10,
        description: `Transaction from ${customerCountry}`,
        severity: "low",
      });
    }

    return signals;
  }

  // ==================== ACTOR HISTORY WITH EXPLANATION ====================
  private static async scoreActorHistoryWithExplanation(
    paymentActorId?: string,
    shardingKey?: string
  ): Promise<RiskSignal[]> {
    const signals: RiskSignal[] = [];

    if (!paymentActorId || !shardingKey || !this.shardRouter) {
      signals.push({
        factor: "no_history",
        weight: this.WEIGHTS.ACTOR_HISTORY,
        score: 40,
        description: "No payment history - first transaction",
        severity: "medium",
      });
      return signals;
    }

    const actor = await this.shardRouter.executeScoped(
      shardingKey,
      async (db) => {
        return db.paymentActor.findUnique({
          where: { id: paymentActorId },
          include: {
            paymentIntents: {
              include: { transaction: true },
              orderBy: { createdAt: "desc" },
              take: 20,
            },
          },
        });
      }
    );

    if (!actor) {
      signals.push({
        factor: "no_history",
        weight: this.WEIGHTS.ACTOR_HISTORY,
        score: 40,
        description: "No payment history available",
        severity: "medium",
      });
      return signals;
    }

    if (actor.isBlocked) {
      signals.push({
        factor: "blocked_actor",
        weight: this.WEIGHTS.ACTOR_HISTORY,
        score: 100,
        description: `User blocked: ${actor.blockReason || "Policy violation"}`,
        severity: "critical",
      });
      return signals;
    }

    const recentPayments = actor.paymentIntents.filter((pi) => pi.transaction);

    if (recentPayments.length === 0) {
      signals.push({
        factor: "no_completed_payments",
        weight: this.WEIGHTS.ACTOR_HISTORY,
        score: 35,
        description: "User has no completed payments",
        severity: "medium",
      });
      return signals;
    }

    const successCount = recentPayments.filter(
      (pi) => pi.transaction?.status === "SUCCEEDED"
    ).length;
    const successRate = successCount / recentPayments.length;

    if (successRate < 0.3) {
      signals.push({
        factor: "low_success_rate",
        weight: this.WEIGHTS.ACTOR_HISTORY,
        score: 85,
        description: `Only ${Math.round(
          successRate * 100
        )}% of past payments succeeded`,
        severity: "critical",
      });
    } else if (successRate < 0.5) {
      signals.push({
        factor: "moderate_success_rate",
        weight: this.WEIGHTS.ACTOR_HISTORY,
        score: 60,
        description: `${Math.round(
          successRate * 100
        )}% of past payments succeeded`,
        severity: "high",
      });
    } else if (successRate < 0.7) {
      signals.push({
        factor: "decent_success_rate",
        weight: this.WEIGHTS.ACTOR_HISTORY,
        score: 40,
        description: `${Math.round(
          successRate * 100
        )}% of past payments succeeded`,
        severity: "medium",
      });
    }

    // High success rate with established history = trusted
    if (actor.transactionCount >= 10 && successRate > 0.9) {
      signals.push({
        factor: "trusted_actor",
        weight: this.WEIGHTS.ACTOR_HISTORY * 0.5,
        score: 5,
        description: `Trusted user: ${actor.transactionCount} successful payments`,
        severity: "low",
      });
    }

    if (signals.length === 0) {
      signals.push({
        factor: "normal_history",
        weight: this.WEIGHTS.ACTOR_HISTORY,
        score: Math.min(actor.riskScore, 50),
        description: `User has ${actor.transactionCount} payment(s) on record`,
        severity: "low",
      });
    }

    return signals;
  }
}

// ==================== RISK RESULT BUILDER ====================

export function buildRiskExplanation(riskScore: any): RiskResult {
  // This function reconstructs the explainable format from stored data
  // Use this when retrieving historical risk scores

  const signals: RiskSignal[] = [];

  // Reconstruct signals from stored data (simplified version)
  if (riskScore.amountScore > 0) {
    signals.push({
      factor: "amount_risk",
      weight: 0.2,
      score: riskScore.amountScore,
      description: `Transaction amount contributed ${riskScore.amountScore} points`,
      severity:
        riskScore.amountScore > 70
          ? "high"
          : riskScore.amountScore > 40
          ? "medium"
          : "low",
    });
  }

  if (riskScore.velocityScore > 0) {
    signals.push({
      factor: "velocity_risk",
      weight: 0.25,
      score: riskScore.velocityScore,
      description: `Payment frequency contributed ${riskScore.velocityScore} points`,
      severity:
        riskScore.velocityScore > 70
          ? "critical"
          : riskScore.velocityScore > 40
          ? "high"
          : "medium",
    });
  }

  // ... similar for other components

  return {
    score: riskScore.score,
    level: riskScore.level,
    recommendation:
      riskScore.level === "BLOCKED"
        ? "DECLINE"
        : riskScore.level === "HIGH"
        ? "REVIEW"
        : "APPROVE",
    signals: signals.sort((a, b) => b.score - a.score),
    summary: {
      total_signals: signals.length,
      critical_signals: signals.filter((s) => s.severity === "critical").length,
      high_signals: signals.filter((s) => s.severity === "high").length,
    },
  };
}

// export class RiskScoringService extends RiskHelper {
//   private static shardRouter: ShardRouter;

//   static initialize(shardRouter: ShardRouter) {
//     this.shardRouter = shardRouter;
//   }

//   public static readonly THRESHOLDS = {
//     LOW: 30,
//     MEDIUM: 60,
//     HIGH: 80,
//   };

//   private static readonly AMOUNT_THRESHOLDS = {
//     SMALL: 100,
//     MEDIUM: 500,
//     LARGE: 2000,
//     VERY_LARGE: 10000,
//   };

//   // uses paymentActorId for sharding
//   static async calculateRiskScore(
//     input: RiskInput,
//     shardingKey: string // use paymentActorId or merchantId as sharding key
//   ): Promise<RiskResult> {
//     if (!this.shardRouter) {
//       throw new Error("RiskScoringService not initialized with ShardRouter");
//     }

//     const rulesTriggered: string[] = [];

//     // Calculate component scores
//     const amountScore = await this.scoreAmount(input.amount, input.currency);

//     // ✅ CHANGED: Use paymentActorId instead of customerId
//     const velocityScore = await this.scoreVelocity(
//       input.paymentActorId,
//       shardingKey
//     );

//     const deviceScore = await this.scoreDevice(
//       input.deviceFingerprint,
//       shardingKey
//     );

//     const ipScore = await this.scoreIP(input.ipAddress, shardingKey);

//     const locationScore = await this.scoreLocation(input.country);

//     // score based on payment actor's history
//     const actorHistoryScore = await this.scoreActorHistory(
//       input.paymentActorId,
//       shardingKey
//     );

//     // calculate weighted overall score with actor history
//     const score = Math.round(
//       amountScore * 0.2 + // 20% weight on amount
//         velocityScore * 0.25 + // 25% on velocity
//         deviceScore * 0.15 + // 15% on device
//         ipScore * 0.15 + // 15% on IP
//         locationScore * 0.1 + // 10% on location
//         actorHistoryScore * 0.15 // 15% on actor history (NEW)
//     );

//     // determine risk level
//     let level: RiskLevel;
//     if (score < this.THRESHOLDS.LOW) {
//       level = "LOW";
//     } else if (score < this.THRESHOLDS.MEDIUM) {
//       level = "MEDIUM";
//     } else if (score < this.THRESHOLDS.HIGH) {
//       level = "HIGH";
//     } else {
//       level = "BLOCKED";
//     }

//     // check rules
//     if (amountScore > 80) rulesTriggered.push("LARGE_AMOUNT");
//     if (velocityScore > 70) rulesTriggered.push("HIGH_VELOCITY");
//     if (deviceScore > 60) rulesTriggered.push("SUSPICIOUS_DEVICE");
//     if (ipScore > 70) rulesTriggered.push("SUSPICIOUS_IP");
//     if (locationScore > 60) rulesTriggered.push("HIGH_RISK_LOCATION");
//     if (actorHistoryScore > 70) rulesTriggered.push("SUSPICIOUS_ACTOR_HISTORY");

//     // determine recommendation
//     let recommendation: "APPROVE" | "REVIEW" | "DECLINE";
//     if (level === "BLOCKED" || score > 90) {
//       recommendation = "DECLINE";
//     } else if (level === "HIGH" || score > 70) {
//       recommendation = "REVIEW";
//     } else {
//       recommendation = "APPROVE";
//     }

//     // store risk score using ShardRouter
//     await this.shardRouter.executeScoped(shardingKey, async (db) => {
//       return db.riskScore.create({
//         data: {
//           paymentIntentId: input.paymentIntentId,
//           paymentActorId: input.paymentActorId,
//           score,
//           level,
//           amountScore,
//           velocityScore,
//           deviceScore,
//           ipScore,
//           locationScore,
//           actorHistoryScore,
//           rulesTriggered,
//           ipAddress: input.ipAddress,
//           country: input.country,
//           deviceFingerprint: input.deviceFingerprint,
//         },
//       });
//     });

//     return {
//       score,
//       level,
//       amountScore,
//       velocityScore,
//       deviceScore,
//       ipScore,
//       locationScore,
//       actorHistoryScore,
//       rulesTriggered,
//       recommendation,
//     };
//   }

//   private static async scoreAmount(
//     amount: number,
//     currency: string
//   ): Promise<number> {
//     const rate = await this.getRate(currency ?? "USD");
//     const normalizedAmount = amount / rate;

//     if (normalizedAmount < this.AMOUNT_THRESHOLDS.SMALL) return 10;
//     if (normalizedAmount < this.AMOUNT_THRESHOLDS.MEDIUM) return 25;
//     if (normalizedAmount < this.AMOUNT_THRESHOLDS.LARGE) return 50;
//     if (normalizedAmount < this.AMOUNT_THRESHOLDS.VERY_LARGE) return 75;
//     return 90;
//   }

//   // score based on PaymentActor velocity
//   private static async scoreVelocity(
//     paymentActorId?: string,
//     shardingKey?: string
//   ): Promise<number> {
//     if (!paymentActorId || !shardingKey || !this.shardRouter) {
//       return 40; // unknown actor = moderate risk
//     }

//     const now = new Date();
//     const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
//     const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

//     // Count recent payment intents for this actor
//     const [hourCount, dayCount] = await Promise.all([
//       this.shardRouter.executeScoped(shardingKey, async (db) => {
//         return db.paymentIntent.count({
//           where: {
//             paymentActorId,
//             createdAt: { gte: oneHourAgo },
//           },
//         });
//       }),
//       this.shardRouter.executeScoped(shardingKey, async (db) => {
//         return db.paymentIntent.count({
//           where: {
//             paymentActorId,
//             createdAt: { gte: oneDayAgo },
//           },
//         });
//       }),
//     ]);

//     // high velocity = higher risk
//     if (hourCount >= 5) return 90; // 5+ attempts in 1 hour
//     if (hourCount >= 3) return 70; // 3-4 attempts in 1 hour
//     if (dayCount >= 10) return 60; // 10+ attempts in 1 day
//     if (dayCount >= 5) return 40;
//     return 15; // normal velocity
//   }

//   // score based on device fingerprint
//   private static async scoreDevice(
//     fingerprint?: string,
//     shardingKey?: string
//   ): Promise<number> {
//     if (!fingerprint) return 30;

//     if (!shardingKey || !this.shardRouter) return 40;

//     // Check if device has been used before
//     const device = await this.shardRouter.executeScoped(
//       shardingKey,
//       async (db) => {
//         return db.device.findFirst({
//           where: { fingerprint },
//         });
//       }
//     );

//     if (!device) return 40; // new device

//     if (device.isTrusted) return 5; // trusted device

//     // check device age
//     const deviceAge = Date.now() - device.createdAt.getTime();
//     const daysSinceCreated = deviceAge / (1000 * 60 * 60 * 24);

//     if (daysSinceCreated < 1) return 50; // very new device
//     if (daysSinceCreated < 7) return 30;
//     return 15; // established device
//   }

//   private static async scoreIP(
//     ipAddress?: string,
//     shardingKey?: string
//   ): Promise<number> {
//     if (!ipAddress) return 35;

//     if (!shardingKey || !this.shardRouter) {
//       // fall back to external IP reputation only
//       const rep = await IPReputationService.checkIP(ipAddress);
//       if (rep.isVPN || rep.isProxy || rep.isTor) return 80;
//       if (rep.isDatacenter) return 60;
//       if (rep.abuseConfidence > 50 || rep.fraudScore > 80) return 75;
//       return 30;
//     }

//     // check if IP has successful payment history
//     const previousUse = await this.shardRouter.executeScoped(
//       shardingKey,
//       async (db) => {
//         return db.transaction.count({
//           where: {
//             ipAddress,
//             status: "SUCCEEDED",
//           },
//         });
//       }
//     );

//     if (previousUse >= 5) return 10;
//     if (previousUse >= 1) return 25;

//     // external threat intelligence check
//     const rep = await IPReputationService.checkIP(ipAddress);

//     if (rep.isVPN || rep.isProxy || rep.isTor) return 80;
//     if (rep.isDatacenter) return 60;
//     if (rep.abuseConfidence > 50 || rep.fraudScore > 80) return 75;

//     return 30;
//   }

//   private static async scoreLocation(
//     country?: string,
//     billingCountry?: string,
//     cardCountry?: string
//   ): Promise<number> {
//     if (!country) return 30;

//     let score = 10;

//     // country mismatches
//     if (billingCountry && country !== billingCountry) score += 20;
//     if (cardCountry && country !== cardCountry) score += 25;

//     // high-risk countries (adjust based on your risk tolerance)
//     const elevatedRiskCountries = ["RU", "UA", "BY"];
//     if (elevatedRiskCountries.includes(country)) score += 20;

//     return Math.min(score, 90);
//   }

//   // score based on PaymentActor's historical behavior
//   private static async scoreActorHistory(
//     paymentActorId?: string,
//     shardingKey?: string
//   ): Promise<number> {
//     if (!paymentActorId || !shardingKey || !this.shardRouter) {
//       return 40; // no history = moderate risk
//     }

//     try {
//       const actor = await this.shardRouter.executeScoped(
//         shardingKey,
//         async (db) => {
//           return db.paymentActor.findUnique({
//             where: { id: paymentActorId },
//             include: {
//               paymentIntents: {
//                 include: {
//                   transaction: true,
//                 },
//                 orderBy: { createdAt: "desc" },
//                 take: 20, // last 20 payments
//               },
//             },
//           });
//         }
//       );

//       if (!actor) return 40;

//       // if actor is blocked, maximum risk
//       if (actor.isBlocked) return 100;

//       // use stored risk metrics
//       if (actor.transactionCount === 0) {
//         return 35; // first time = slightly elevated risk
//       }

//       // calculate success rate from recent payments
//       const recentPayments = actor.paymentIntents.filter(
//         (pi) => pi.transaction
//       );
//       if (recentPayments.length === 0) return 30;

//       const successCount = recentPayments.filter(
//         (pi) => pi.transaction?.status === "SUCCEEDED"
//       ).length;

//       const successRate = successCount / recentPayments.length;

//       // low success rate = higher risk
//       if (successRate < 0.3) return 85; // < 30% success
//       if (successRate < 0.5) return 60; // < 50% success
//       if (successRate < 0.7) return 40; // < 70% success

//       // high success rate with established history = low risk
//       if (actor.transactionCount >= 10 && successRate > 0.9) {
//         return 5; // trusted actor
//       }

//       // use the stored risk score as a baseline
//       return Math.min(actor.riskScore, 50);
//     } catch (error) {
//       return 40; // Error = moderate risk
//     }
//   }

//   // get risk score for payment intent
//   static async getRiskScore(paymentIntentId: string, shardingKey: string) {
//     if (!this.shardRouter) {
//       throw new Error("RiskScoringService not initialized");
//     }

//     return await this.shardRouter.executeScoped(shardingKey, async (db) => {
//       return db.riskScore.findUnique({
//         where: { paymentIntentId },
//       });
//     });
//   }

//   // get PaymentActor risk profile (replaces getCustomerRiskProfile)
//   static async getActorRiskProfile(
//     paymentActorId: string,
//     shardingKey: string
//   ) {
//     if (!this.shardRouter) {
//       throw new Error("RiskScoringService not initialized");
//     }

//     const [actor, recentScores, paymentIntents] = await Promise.all([
//       this.shardRouter.executeScoped(shardingKey, async (db) => {
//         return db.paymentActor.findUnique({
//           where: { id: paymentActorId },
//         });
//       }),
//       this.shardRouter.executeScoped(shardingKey, async (db) => {
//         return db.riskScore.findMany({
//           where: { paymentActorId },
//           orderBy: { createdAt: "desc" },
//           take: 10,
//         });
//       }),
//       this.shardRouter.executeScoped(shardingKey, async (db) => {
//         return db.paymentIntent.findMany({
//           where: { paymentActorId },
//           include: { transaction: true },
//           orderBy: { createdAt: "desc" },
//           take: 50,
//         });
//       }),
//     ]);

//     if (!actor) {
//       throw new Error("PaymentActor not found");
//     }

//     // calculate statistics
//     const avgScore =
//       recentScores.length > 0
//         ? Math.round(
//             recentScores.reduce((sum, s) => sum + s.score, 0) /
//               recentScores.length
//           )
//         : 0;

//     const successfulPayments = paymentIntents.filter(
//       (pi) => pi.transaction?.status === "SUCCEEDED"
//     );

//     const successRate =
//       paymentIntents.length > 0
//         ? successfulPayments.length / paymentIntents.length
//         : 0;

//     const totalPaid = actor.totalPaid.toNumber();

//     return {
//       paymentActorId,
//       avgRiskScore: avgScore,
//       transactionCount: actor.transactionCount,
//       successRate: Math.round(successRate * 100),
//       totalPaid,
//       currentRiskLevel: actor.riskLevel,
//       isBlocked: actor.isBlocked,
//       blockReason: actor.blockReason,
//       firstSeenAt: actor.firstSeenAt,
//       lastSeenAt: actor.lastSeenAt,
//       recentScores: recentScores.map((s) => ({
//         score: s.score,
//         level: s.level,
//         date: s.createdAt,
//       })),
//     };
//   }
// }

// export type { RiskInput, RiskResult };
