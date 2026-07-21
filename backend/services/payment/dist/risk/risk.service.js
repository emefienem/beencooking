"use strict";
// // backend/services/payment/src/risk/risk.service.ts
// /** AI RISK SCORING SERVICE (HEURISTIC V0) */
// import { Currency, Prisma, RiskLevel } from "@shared/generated/prisma";
// import { RiskHelper } from "./risk.helper";
// import { IPReputationService } from "./ipreputation";
// import { ShardRouter } from "@shared/database/shard-router";
// import { PrismaClient } from "@shared/generated/prisma";
// import { SupportedCountry } from "@shared/domain/country/country.config";
// import { RiskInput, RiskResult, RiskSignal } from "./risk.types";
// import { RedisClient } from "@shared/database/redis";
// import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
// import { Logger } from "@shared/logger/logger";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RiskScoringService = void 0;
exports.buildRiskExplanation = buildRiskExplanation;
// function toRiskSignalJSON(signal: RiskSignal): Prisma.InputJsonObject {
//   return {
//     factor: signal.factor,
//     score: signal.score,
//     weight: signal.weight,
//     severity: signal.severity,
//     explanation: signal.description,
//   };
// }
// // ==================== RISK CONTEXT ====================
// interface RiskContext {
//   actor: {
//     id: string;
//     isBlocked: boolean;
//     blockReason: string | null;
//     transactionCount: number;
//     riskScore: number;
//   } | null;
//   succeededIntents: Array<{ amount: Prisma.Decimal; createdAt: Date }>;
//   allRecentIntents: Array<{
//     createdAt: Date;
//     transaction: { status: string } | null;
//   }>;
//   device: {
//     confidence: number;
//     device: { firstSeenAt: Date; isTrusted: boolean };
//   } | null;
//   ipSuccessCount: number;
// }
// interface VelocityCounts {
//   hourCount: number;
//   dayCount: number;
// }
// // ==================== RISK SCORING SERVICE ====================
// export class RiskScoringService extends RiskHelper {
//   private static shardRouter: ShardRouter;
//   private static redis: RedisClient;
//   static initialize(shardRouter: ShardRouter, redis?: RedisClient) {
//     this.shardRouter = shardRouter;
//     if (redis) {
//       this.redis = redis;
//     }
//   }
//   public static readonly THRESHOLDS = {
//     LOW: 30,
//     MEDIUM: 60,
//     HIGH: 80,
//   };
//   private static readonly WEIGHTS = {
//     AMOUNT: 0.2,
//     VELOCITY: 0.25,
//     DEVICE: 0.15,
//     IP: 0.15,
//     LOCATION: 0.1,
//     ACTOR_HISTORY: 0.15,
//   };
//   private static isPrivateOrLoopback(ip: string): boolean {
//     return (
//       ip === "127.0.0.1" ||
//       ip === "::1" ||
//       ip.startsWith("::ffff:127.") ||
//       ip.startsWith("10.") ||
//       ip.startsWith("192.168.") ||
//       /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
//     );
//   }
//   // ==================== CONTEXT LOADER ====================
//   private static async loadRiskContext(
//     db: PrismaClient,
//     paymentActorId: string | undefined,
//     deviceFingerprint: string | undefined,
//     ipAddress: string | undefined,
//   ): Promise<RiskContext> {
//     if (!paymentActorId) {
//       return {
//         actor: null,
//         succeededIntents: [],
//         allRecentIntents: [],
//         device: null,
//         ipSuccessCount: 0,
//       };
//     }
//     const [actor, device, ipSuccessCount] = await Promise.all([
//       db.paymentActor.findUnique({
//         where: { id: paymentActorId },
//         include: {
//           paymentIntents: {
//             select: {
//     amount:true,
//     createdAt:true,
//     transaction:{
//         select:{
//             status:true
//         }
//     }
// },
//             orderBy: { createdAt: "desc" },
//             take: 20,
//           },
//         },
//       }),
//       deviceFingerprint
//         ? db.paymentActorDevice.findFirst({
//             where: {
//               paymentActorId,
//               device: { fingerprint: deviceFingerprint },
//             },
//             include: { device: true },
//           })
//         : Promise.resolve(null),
//       ipAddress
//         ? db.transaction.count({
//             where: { ipAddress, status: "SUCCEEDED" },
//           })
//         : Promise.resolve(0),
//     ]);
//     const allRecentIntents = actor?.paymentIntents ?? [];
//     const succeededIntents = allRecentIntents
//       .filter((pi) => pi.transaction?.status === "SUCCEEDED")
//       .slice(0, 10);
//     return {
//       actor: actor
//         ? {
//             id: actor.id,
//             isBlocked: actor.isBlocked,
//             blockReason: actor.blockReason,
//             transactionCount: actor.transactionCount,
//             riskScore: actor.riskScore,
//           }
//         : null,
//       succeededIntents,
//       allRecentIntents,
//       device,
//       ipSuccessCount,
//     };
//   }
//   // ==================== VELOCITY LOADER ====================
//   private static async loadVelocityCounts(
//     db: PrismaClient,
//     paymentActorId: string,
//     now: Date,
//   ): Promise<VelocityCounts> {
//     const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
//     const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
//     const recent = await db.paymentIntent.findMany({
//       where: { paymentActorId, createdAt: { gte: oneDayAgo } },
//       select: { createdAt: true },
//     });
//     return {
//       dayCount: recent.length,
//       hourCount: recent.filter((pi) => pi.createdAt >= oneHourAgo).length,
//     };
//   }
//   // ==================== MAIN SCORING FUNCTION ====================
//   static async calculateRiskScore(
//     input: RiskInput,
//     shardingKey: string,
//   ): Promise<RiskResult> {
//     if (this.redis) {
//       try {
//         SystemFlagGuard.ensureRiskEngineEnabled();
//       } catch (error) {
//         Logger.warn(
//           "Risk engine disabled - returning default risk assessment",
//           { paymentIntentId: input.paymentIntentId, context: input.context },
//         );
//         return {
//           score: 50,
//           level: "MEDIUM" as RiskLevel,
//           recommendation: "REVIEW",
//           signals: [
//             {
//               factor: "risk_engine_disabled",
//               weight: 1.0,
//               score: 50,
//               description: "Risk engine is temporarily disabled",
//               severity: "medium",
//             },
//           ],
//           summary: { total_signals: 1, critical_signals: 0, high_signals: 0 },
//           rulesTriggered: ["RISK_ENGINE_DISABLED"],
//         };
//       }
//     }
//     if (!this.shardRouter)
//       throw new Error("RiskScoringService not initialized with ShardRouter");
//     const now = new Date();
//     return this.shardRouter.executeScoped(shardingKey, async (db) => {
//       const context = await this.loadRiskContext(
//         db,
//         input.paymentActorId,
//         input.deviceFingerprint,
//         input.ipAddress,
//       );
//       const velocityCounts = input.paymentActorId
//         ? await this.loadVelocityCounts(db, input.paymentActorId, now)
//         : null;
//       const amountSignals = await this.scoreAmountWithExplanation(
//         input.amount,
//         input.currency,
//         context,
//       );
//       const velocitySignals = this.scoreVelocityFromCounts(velocityCounts);
//       const deviceSignals = this.scoreDeviceWithExplanation(
//         input.deviceFingerprint,
//         context,
//       );
//       const ipSignals = await this.scoreIPWithExplanation(
//         input.ipAddress,
//         context,
//       );
//       const locationSignals = this.scoreLocationWithExplanation(
//         input.country,
//         input.merchantCountry,
//       );
//       const actorSignals = this.scoreActorHistoryWithExplanation(context);
//       const signals: RiskSignal[] = [
//         ...amountSignals,
//         ...velocitySignals,
//         ...deviceSignals,
//         ...ipSignals,
//         ...locationSignals,
//         ...actorSignals,
//       ];
//       const score = Math.round(
//         signals.reduce(
//           (total, signal) => total + signal.score * signal.weight,
//           0,
//         ),
//       );
//       let level: RiskLevel;
//       if (score < this.THRESHOLDS.LOW) level = "LOW";
//       else if (score < this.THRESHOLDS.MEDIUM) level = "MEDIUM";
//       else if (score < this.THRESHOLDS.HIGH) level = "HIGH";
//       else level = "BLOCKED";
//       let recommendation: "APPROVE" | "REVIEW" | "DECLINE";
//       if (input.context === "INTENT") {
//         if (level === "BLOCKED" || score > 90) recommendation = "DECLINE";
//         else if (level === "HIGH" || score > 70) recommendation = "REVIEW";
//         else recommendation = "APPROVE";
//       } else {
//         if (level === "BLOCKED" || score > 90) recommendation = "DECLINE";
//         else if (level === "HIGH") recommendation = "REVIEW";
//         else recommendation = "APPROVE";
//       }
//       const summary = {
//         total_signals: signals.length,
//         critical_signals: signals.filter((s) => s.severity === "critical")
//           .length,
//         high_signals: signals.filter((s) => s.severity === "high").length,
//       };
//       const sortedSignals = signals.sort((a, b) => {
//         const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
//         if (severityOrder[a.severity] !== severityOrder[b.severity]) {
//           return severityOrder[a.severity] - severityOrder[b.severity];
//         }
//         return b.score - a.score;
//       });
//       const rulesTriggered = sortedSignals
//         .filter((s) => s.severity === "high" || s.severity === "critical")
//         .map((s) => s.factor.toUpperCase());
//       const amountScore = Math.round(
//         amountSignals.reduce((sum, s) => sum + s.score, 0),
//       );
//       const velocityScore = Math.round(
//         velocitySignals.reduce((sum, s) => sum + s.score, 0),
//       );
//       const deviceScore = Math.round(
//         deviceSignals.reduce((sum, s) => sum + s.score, 0),
//       );
//       const ipScore = Math.round(
//         ipSignals.reduce((sum, s) => sum + s.score, 0),
//       );
//       const locationScore = Math.round(
//         locationSignals.reduce((sum, s) => sum + s.score, 0),
//       );
//       const actorHistoryScore = Math.round(
//         actorSignals.reduce((sum, s) => sum + s.score, 0),
//       );
//       const contextMeta = {
//         source: "heuristic_v0",
//         reason:
//           input.context === "INTENT" ? "pre_authorization" : "post_settlement",
//       };
//       const jsonSignals = sortedSignals.map(toRiskSignalJSON);
//       await db.$transaction(async (tx) => {
//         const existing = await tx.riskScore.findUnique({
//           where: { paymentIntentId: input.paymentIntentId },
//           select: {
//             id: true,
//             paymentIntentId: true,
//             paymentActorId: true,
//             phase: true,
//             context: true,
//             score: true,
//             level: true,
//             amountScore: true,
//             velocityScore: true,
//             deviceScore: true,
//             ipScore: true,
//             locationScore: true,
//             actorHistoryScore: true,
//             rulesTriggered: true,
//             signals: true,
//             ipAddress: true,
//             country: true,
//             deviceFingerprint: true,
//             createdAt: true,
//           },
//         });
//         if (existing) {
//           await tx.riskScoreHistory.create({
//             data: {
//               riskScoreId: existing.id,
//               paymentIntentId: existing.paymentIntentId,
//               paymentActorId: existing.paymentActorId,
//               phase: existing.phase,
//               context: existing.context ?? Prisma.DbNull,
//               score: existing.score,
//               level: existing.level,
//               amountScore: existing.amountScore,
//               velocityScore: existing.velocityScore,
//               deviceScore: existing.deviceScore,
//               ipScore: existing.ipScore,
//               locationScore: existing.locationScore,
//               actorHistoryScore: existing.actorHistoryScore,
//               rulesTriggered: existing.rulesTriggered,
//               signals: existing.signals ?? [],
//               ipAddress: existing.ipAddress,
//               country: existing.country,
//               deviceFingerprint: existing.deviceFingerprint,
//               createdAt: existing.createdAt,
//             },
//           });
//         }
//         const sharedFields = {
//           phase: input.context,
//           context: contextMeta,
//           score,
//           level,
//           amountScore,
//           velocityScore,
//           deviceScore,
//           ipScore,
//           locationScore,
//           actorHistoryScore,
//           rulesTriggered,
//           signals: jsonSignals,
//           ipAddress: input.ipAddress,
//           country: input.country,
//           deviceFingerprint: input.deviceFingerprint,
//         };
//         await tx.riskScore.upsert({
//           where: { paymentIntentId: input.paymentIntentId },
//           update: sharedFields,
//           create: {
//             paymentIntentId: input.paymentIntentId,
//             paymentActorId: input.paymentActorId,
//             ...sharedFields,
//           },
//         });
//       });
//       return {
//         score,
//         level,
//         recommendation,
//         signals: sortedSignals,
//         summary,
//         rulesTriggered,
//       };
//     });
//   }
//   // ==================== AMOUNT RISK WITH EXPLANATION ====================
//   private static async scoreAmountWithExplanation(
//     amount: number,
//     currency: Currency,
//     context: RiskContext,
//   ): Promise<RiskSignal[]> {
//     const signals: RiskSignal[] = [];
//     const rate = await this.getRate(currency);
//     const normalizedAmount = amount / rate;
//     if (normalizedAmount >= 10000) {
//       signals.push({
//         factor: "large_amount",
//         weight: this.WEIGHTS.AMOUNT,
//         score: 90,
//         description: `Transaction amount €${normalizedAmount.toFixed(2)} is very large`,
//         severity: "critical",
//       });
//     } else if (normalizedAmount >= 2000) {
//       signals.push({
//         factor: "elevated_amount",
//         weight: this.WEIGHTS.AMOUNT,
//         score: 75,
//         description: `Transaction amount €${normalizedAmount.toFixed(2)} is elevated`,
//         severity: "high",
//       });
//     } else if (normalizedAmount >= 500) {
//       signals.push({
//         factor: "moderate_amount",
//         weight: this.WEIGHTS.AMOUNT,
//         score: 50,
//         description: `Transaction amount €${normalizedAmount.toFixed(2)} is moderate`,
//         severity: "medium",
//       });
//     } else {
//       signals.push({
//         factor: "normal_amount",
//         weight: this.WEIGHTS.AMOUNT,
//         score: 10,
//         description: `Transaction amount €${normalizedAmount.toFixed(2)} is within normal range`,
//         severity: "low",
//       });
//     }
//     if (context.actor && context.succeededIntents.length > 0) {
//       const avgPastAmount =
//         context.succeededIntents.reduce(
//           (sum, pi) => sum + Number(pi.amount),
//           0,
//         ) / context.succeededIntents.length;
//       const spike = amount / avgPastAmount;
//       if (spike > 5) {
//         signals.push({
//           factor: "amount_spike_extreme",
//           weight: this.WEIGHTS.AMOUNT * 0.5,
//           score: 85,
//           description: `Amount is ${spike.toFixed(1)}x higher than user's average (€${avgPastAmount.toFixed(2)})`,
//           severity: "critical",
//         });
//       } else if (spike > 3) {
//         signals.push({
//           factor: "amount_spike_high",
//           weight: this.WEIGHTS.AMOUNT * 0.3,
//           score: 60,
//           description: `Amount is ${spike.toFixed(1)}x higher than user's average (€${avgPastAmount.toFixed(2)})`,
//           severity: "high",
//         });
//       }
//     }
//     return signals;
//   }
//   // ==================== VELOCITY RISK WITH EXPLANATION ====================
//   // takes pre-loaded counts instead of querying itself.
//   private static scoreVelocityFromCounts(
//     counts: VelocityCounts | null,
//   ): RiskSignal[] {
//     const signals: RiskSignal[] = [];
//     if (!counts) {
//       signals.push({
//         factor: "unknown_actor",
//         weight: this.WEIGHTS.VELOCITY,
//         score: 40,
//         description: "First time user - no payment history",
//         severity: "medium",
//       });
//       return signals;
//     }
//     const { hourCount, dayCount } = counts;
//     if (hourCount >= 5) {
//       signals.push({
//         factor: "high_velocity_hour",
//         weight: this.WEIGHTS.VELOCITY,
//         score: 90,
//         description: `${hourCount} payment attempts in the last hour`,
//         severity: "critical",
//       });
//     } else if (hourCount >= 3) {
//       signals.push({
//         factor: "elevated_velocity_hour",
//         weight: this.WEIGHTS.VELOCITY,
//         score: 70,
//         description: `${hourCount} payment attempts in the last hour`,
//         severity: "high",
//       });
//     }
//     if (dayCount >= 10) {
//       signals.push({
//         factor: "high_velocity_day",
//         weight: this.WEIGHTS.VELOCITY * 0.5,
//         score: 60,
//         description: `${dayCount} payment attempts in the last 24 hours`,
//         severity: "high",
//       });
//     } else if (dayCount >= 5) {
//       signals.push({
//         factor: "moderate_velocity_day",
//         weight: this.WEIGHTS.VELOCITY * 0.3,
//         score: 40,
//         description: `${dayCount} payment attempts in the last 24 hours`,
//         severity: "medium",
//       });
//     }
//     if (signals.length === 0) {
//       signals.push({
//         factor: "normal_velocity",
//         weight: this.WEIGHTS.VELOCITY,
//         score: 15,
//         description: "Payment frequency is within normal range",
//         severity: "low",
//       });
//     }
//     return signals;
//   }
//   // ==================== DEVICE RISK WITH EXPLANATION ====================
//   private static scoreDeviceWithExplanation(
//     fingerprint: string | undefined,
//     context: RiskContext,
//   ): RiskSignal[] {
//     const signals: RiskSignal[] = [];
//     if (!fingerprint) {
//       signals.push({
//         factor: "no_device_fingerprint",
//         weight: this.WEIGHTS.DEVICE,
//         score: 30,
//         description: "No device fingerprint provided",
//         severity: "medium",
//       });
//       return signals;
//     }
//     if (!context.actor) {
//       signals.push({
//         factor: "unverified_device",
//         weight: this.WEIGHTS.DEVICE,
//         score: 40,
//         description: "Device not verified for this actor",
//         severity: "medium",
//       });
//       return signals;
//     }
//     const actorDevice = context.device;
//     if (!actorDevice) {
//       signals.push({
//         factor: "new_device_for_actor",
//         weight: this.WEIGHTS.DEVICE,
//         score: 50,
//         description: "Device not seen before for this user",
//         severity: "high",
//       });
//       return signals;
//     }
//     const deviceAge = Date.now() - actorDevice.device.firstSeenAt.getTime();
//     const daysSinceFirstSeen = deviceAge / (1000 * 60 * 60 * 24);
//     const confidenceScore = Math.max(5, 50 * (1 - actorDevice.confidence));
//     signals.push({
//       factor: "known_device_for_actor",
//       weight: this.WEIGHTS.DEVICE,
//       score: confidenceScore,
//       description: `Device seen before for this user with confidence ${actorDevice.confidence}`,
//       severity: actorDevice.confidence > 0.8 ? "low" : "medium",
//     });
//     if (daysSinceFirstSeen < 1) {
//       signals.push({
//         factor: "very_new_device",
//         weight: this.WEIGHTS.DEVICE,
//         score: 50,
//         description: "Device first seen less than 24 hours ago",
//         severity: "high",
//       });
//     } else if (daysSinceFirstSeen < 7) {
//       signals.push({
//         factor: "recent_device",
//         weight: this.WEIGHTS.DEVICE,
//         score: 30,
//         description: `Device first seen ${Math.floor(daysSinceFirstSeen)} days ago`,
//         severity: "medium",
//       });
//     } else {
//       signals.push({
//         factor: "established_device",
//         weight: this.WEIGHTS.DEVICE,
//         score: 10,
//         description: `Device first seen ${Math.floor(daysSinceFirstSeen)} days ago`,
//         severity: "low",
//       });
//     }
//     if (actorDevice.device.isTrusted) {
//       signals.push({
//         factor: "trusted_device",
//         weight: this.WEIGHTS.DEVICE,
//         score: 5,
//         description: "Device is marked trusted for this user",
//         severity: "low",
//       });
//     }
//     return signals;
//   }
//   // ==================== IP RISK WITH EXPLANATION ====================
//   private static async scoreIPWithExplanation(
//     ipAddress: string | undefined,
//     context: RiskContext,
//   ): Promise<RiskSignal[]> {
//     const signals: RiskSignal[] = [];
//     if (!ipAddress) {
//       signals.push({
//         factor: "no_ip_address",
//         weight: this.WEIGHTS.IP,
//         score: 35,
//         description: "No IP address provided",
//         severity: "medium",
//       });
//       return signals;
//     }
//     if (this.isPrivateOrLoopback(ipAddress)) {
//       signals.push({
//         factor: "clean_ip",
//         weight: this.WEIGHTS.IP,
//         score: 30,
//         description: "IP address appears clean, no history",
//         severity: "low",
//       });
//       return signals;
//     }
//     let rep;
//     try {
//       rep = await IPReputationService.checkIP(ipAddress, {
//         waitForResult: false,
//         timeoutMs: 500,
//       });
//     } catch (err) {
//       Logger.warn("IP reputation check threw unexpectedly", {
//         ipAddress,
//         error: (err as Error).message,
//       });
//       signals.push({
//         factor: "ip_reputation_unavailable",
//         weight: this.WEIGHTS.IP,
//         score: 30,
//         description: "IP reputation check unavailable",
//         severity: "medium",
//       });
//       return signals;
//     }
//     if (rep.isTor) {
//       signals.push({
//         factor: "tor_network",
//         weight: this.WEIGHTS.IP,
//         score: 95,
//         description: "Connection through Tor network detected",
//         severity: "critical",
//       });
//     } else if (rep.isVPN || rep.isProxy) {
//       signals.push({
//         factor: "vpn_proxy",
//         weight: this.WEIGHTS.IP,
//         score: 80,
//         description: "VPN or proxy connection detected",
//         severity: "critical",
//       });
//     } else if (rep.isDatacenter) {
//       signals.push({
//         factor: "datacenter_ip",
//         weight: this.WEIGHTS.IP,
//         score: 60,
//         description: "IP belongs to datacenter, not residential",
//         severity: "high",
//       });
//     }
//     if (rep.fraudScore > 80) {
//       signals.push({
//         factor: "high_fraud_score",
//         weight: this.WEIGHTS.IP * 0.5,
//         score: 75,
//         description: `IP has high fraud score: ${rep.fraudScore}/100`,
//         severity: "critical",
//       });
//     } else if (rep.abuseConfidence > 50) {
//       signals.push({
//         factor: "abuse_reports",
//         weight: this.WEIGHTS.IP * 0.3,
//         score: 60,
//         description: `IP has ${rep.abuseConfidence}% abuse confidence`,
//         severity: "high",
//       });
//     }
//     if (context.ipSuccessCount >= 5) {
//       signals.push({
//         factor: "known_good_ip",
//         weight: this.WEIGHTS.IP * 0.3,
//         score: 10,
//         description: `IP has ${context.ipSuccessCount} successful payments`,
//         severity: "low",
//       });
//     } else if (context.ipSuccessCount >= 1) {
//       signals.push({
//         factor: "some_history",
//         weight: this.WEIGHTS.IP * 0.2,
//         score: 25,
//         description: `IP has ${context.ipSuccessCount} successful payment(s)`,
//         severity: "low",
//       });
//     }
//     if (signals.length === 0) {
//       signals.push({
//         factor: "clean_ip",
//         weight: this.WEIGHTS.IP,
//         score: 30,
//         description: "IP address appears clean, no history",
//         severity: "low",
//       });
//     }
//     return signals;
//   }
//   // ==================== LOCATION RISK WITH EXPLANATION ====================
//   private static scoreLocationWithExplanation(
//     customerCountry?: SupportedCountry,
//     merchantCountry?: SupportedCountry,
//   ): RiskSignal[] {
//     const signals: RiskSignal[] = [];
//     if (!customerCountry) {
//       signals.push({
//         factor: "unknown_location",
//         weight: this.WEIGHTS.LOCATION,
//         score: 30,
//         description: "Customer location unknown",
//         severity: "medium",
//       });
//       return signals;
//     }
//     if (merchantCountry && customerCountry !== merchantCountry) {
//       signals.push({
//         factor: "country_mismatch",
//         weight: this.WEIGHTS.LOCATION,
//         score: 30,
//         description: `Customer in ${customerCountry}, merchant in ${merchantCountry}`,
//         severity: "medium",
//       });
//     }
//     const elevatedRiskCountries = ["RU", "UA", "BY"];
//     if (elevatedRiskCountries.includes(customerCountry)) {
//       signals.push({
//         factor: "elevated_risk_country",
//         weight: this.WEIGHTS.LOCATION * 0.5,
//         score: 50,
//         description: `Transaction from elevated-risk country: ${customerCountry}`,
//         severity: "high",
//       });
//     }
//     if (signals.length === 0) {
//       signals.push({
//         factor: "normal_location",
//         weight: this.WEIGHTS.LOCATION,
//         score: 10,
//         description: `Transaction from ${customerCountry}`,
//         severity: "low",
//       });
//     }
//     return signals;
//   }
//   // ==================== ACTOR HISTORY WITH EXPLANATION ====================
//   private static scoreActorHistoryWithExplanation(
//     context: RiskContext,
//   ): RiskSignal[] {
//     const signals: RiskSignal[] = [];
//     if (!context.actor) {
//       signals.push({
//         factor: "no_history",
//         weight: this.WEIGHTS.ACTOR_HISTORY,
//         score: 40,
//         description: "No payment history - first transaction",
//         severity: "medium",
//       });
//       return signals;
//     }
//     if (context.actor.isBlocked) {
//       signals.push({
//         factor: "blocked_actor",
//         weight: this.WEIGHTS.ACTOR_HISTORY,
//         score: 100,
//         description: `User blocked: ${context.actor.blockReason || "Policy violation"}`,
//         severity: "critical",
//       });
//       return signals;
//     }
//     const recentPayments = context.allRecentIntents.filter(
//       (pi) => pi.transaction,
//     );
//     if (recentPayments.length === 0) {
//       signals.push({
//         factor: "no_completed_payments",
//         weight: this.WEIGHTS.ACTOR_HISTORY,
//         score: 35,
//         description: "User has no completed payments",
//         severity: "medium",
//       });
//       return signals;
//     }
//     const successCount = recentPayments.filter(
//       (pi) => pi.transaction?.status === "SUCCEEDED",
//     ).length;
//     const successRate = successCount / recentPayments.length;
//     if (successRate < 0.3) {
//       signals.push({
//         factor: "low_success_rate",
//         weight: this.WEIGHTS.ACTOR_HISTORY,
//         score: 85,
//         description: `Only ${Math.round(successRate * 100)}% of past payments succeeded`,
//         severity: "critical",
//       });
//     } else if (successRate < 0.5) {
//       signals.push({
//         factor: "moderate_success_rate",
//         weight: this.WEIGHTS.ACTOR_HISTORY,
//         score: 60,
//         description: `${Math.round(successRate * 100)}% of past payments succeeded`,
//         severity: "high",
//       });
//     } else if (successRate < 0.7) {
//       signals.push({
//         factor: "decent_success_rate",
//         weight: this.WEIGHTS.ACTOR_HISTORY,
//         score: 40,
//         description: `${Math.round(successRate * 100)}% of past payments succeeded`,
//         severity: "medium",
//       });
//     }
//     if (context.actor.transactionCount >= 10 && successRate > 0.9) {
//       signals.push({
//         factor: "trusted_actor",
//         weight: this.WEIGHTS.ACTOR_HISTORY * 0.5,
//         score: 5,
//         description: `Trusted user: ${context.actor.transactionCount} successful payments`,
//         severity: "low",
//       });
//     }
//     if (signals.length === 0) {
//       signals.push({
//         factor: "normal_history",
//         weight: this.WEIGHTS.ACTOR_HISTORY,
//         score: Math.min(context.actor.riskScore, 50),
//         description: `User has ${context.actor.transactionCount} payment(s) on record`,
//         severity: "low",
//       });
//     }
//     return signals;
//   }
// }
// // ==================== RISK RESULT BUILDER ====================
// export function buildRiskExplanation(riskScore: any): RiskResult {
//   const signals: RiskSignal[] = [];
//   if (riskScore.amountScore > 0) {
//     signals.push({
//       factor: "amount_risk",
//       weight: 0.2,
//       score: riskScore.amountScore,
//       description: `Transaction amount contributed ${riskScore.amountScore} points`,
//       severity:
//         riskScore.amountScore > 70
//           ? "high"
//           : riskScore.amountScore > 40
//             ? "medium"
//             : "low",
//     });
//   }
//   if (riskScore.velocityScore > 0) {
//     signals.push({
//       factor: "velocity_risk",
//       weight: 0.25,
//       score: riskScore.velocityScore,
//       description: `Payment frequency contributed ${riskScore.velocityScore} points`,
//       severity:
//         riskScore.velocityScore > 70
//           ? "critical"
//           : riskScore.velocityScore > 40
//             ? "high"
//             : "medium",
//     });
//   }
//   return {
//     score: riskScore.score,
//     level: riskScore.level,
//     recommendation:
//       riskScore.level === "BLOCKED"
//         ? "DECLINE"
//         : riskScore.level === "HIGH"
//           ? "REVIEW"
//           : "APPROVE",
//     signals: signals.sort((a, b) => b.score - a.score),
//     summary: {
//       total_signals: signals.length,
//       critical_signals: signals.filter((s) => s.severity === "critical").length,
//       high_signals: signals.filter((s) => s.severity === "high").length,
//     },
//     rulesTriggered: riskScore.rulesTriggered || [],
//   };
// }
// backend/services/payment/src/risk/risk.service.ts
/** AI RISK SCORING SERVICE (HEURISTIC V0) */
const prisma_1 = require("@shared/generated/prisma");
const risk_helper_1 = require("./risk.helper");
const ipreputation_1 = require("./ipreputation");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const logger_1 = require("@shared/logger/logger");
function toRiskSignalJSON(signal) {
    return {
        factor: signal.factor,
        score: signal.score,
        weight: signal.weight,
        severity: signal.severity,
        explanation: signal.description,
    };
}
// ==================== RISK SCORING SERVICE ====================
class RiskScoringService extends risk_helper_1.RiskHelper {
    static initialize(shardRouter, redis) {
        this.shardRouter = shardRouter;
        if (redis) {
            this.redis = redis;
        }
    }
    static isPrivateOrLoopback(ip) {
        return (ip === "127.0.0.1" ||
            ip === "::1" ||
            ip.startsWith("::ffff:127.") ||
            ip.startsWith("10.") ||
            ip.startsWith("192.168.") ||
            /^172\.(1[6-9]|2\d|3[01])\./.test(ip));
    }
    static isSyntheticTraffic(userAgent) {
        if (!userAgent)
            return false;
        return /k6\//i.test(userAgent) || /grafana-k6/i.test(userAgent);
    }
    // ==================== CONTEXT LOADER ====================
    static async loadRiskContext(db, paymentActorId, deviceFingerprint, ipAddress) {
        if (!paymentActorId) {
            return {
                actor: null,
                succeededIntents: [],
                allRecentIntents: [],
                device: null,
                ipSuccessCount: 0,
            };
        }
        const [actor, device, ipSuccessCount] = await Promise.all([
            db.paymentActor.findUnique({
                where: { id: paymentActorId },
                include: {
                    paymentIntents: {
                        select: {
                            amount: true,
                            createdAt: true,
                            transaction: {
                                select: {
                                    status: true,
                                },
                            },
                        },
                        orderBy: { createdAt: "desc" },
                        take: 20,
                    },
                },
            }),
            deviceFingerprint
                ? db.paymentActorDevice.findFirst({
                    where: {
                        paymentActorId,
                        device: { fingerprint: deviceFingerprint },
                    },
                    include: { device: true },
                })
                : Promise.resolve(null),
            ipAddress
                ? db.transaction.count({
                    where: { ipAddress, status: "SUCCEEDED" },
                })
                : Promise.resolve(0),
        ]);
        const allRecentIntents = actor?.paymentIntents ?? [];
        const succeededIntents = allRecentIntents
            .filter((pi) => pi.transaction?.status === "SUCCEEDED")
            .slice(0, 10);
        return {
            actor: actor
                ? {
                    id: actor.id,
                    isBlocked: actor.isBlocked,
                    blockReason: actor.blockReason,
                    transactionCount: actor.transactionCount,
                    riskScore: actor.riskScore,
                }
                : null,
            succeededIntents,
            allRecentIntents,
            device,
            ipSuccessCount,
        };
    }
    // ==================== VELOCITY LOADER ====================
    static async loadVelocityCounts(db, paymentActorId, now) {
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
        const recent = await db.paymentIntent.findMany({
            where: { paymentActorId, createdAt: { gte: oneDayAgo } },
            select: { createdAt: true },
        });
        return {
            dayCount: recent.length,
            hourCount: recent.filter((pi) => pi.createdAt >= oneHourAgo).length,
        };
    }
    // ==================== PERSISTENCE (deferred, fire-and-forget) ====================
    static async persistRiskScore(shardingKey, paymentIntentId, paymentActorId, contextMeta, score, level, amountScore, velocityScore, deviceScore, ipScore, locationScore, actorHistoryScore, rulesTriggered, jsonSignals, ipAddress, country, deviceFingerprint, phase) {
        await this.shardRouter.executeScoped(shardingKey, async (db) => {
            await db.$transaction(async (tx) => {
                const existing = await tx.riskScore.findUnique({
                    where: { paymentIntentId },
                    select: {
                        id: true,
                        paymentIntentId: true,
                        paymentActorId: true,
                        phase: true,
                        context: true,
                        score: true,
                        level: true,
                        amountScore: true,
                        velocityScore: true,
                        deviceScore: true,
                        ipScore: true,
                        locationScore: true,
                        actorHistoryScore: true,
                        rulesTriggered: true,
                        signals: true,
                        ipAddress: true,
                        country: true,
                        deviceFingerprint: true,
                        createdAt: true,
                    },
                });
                if (existing) {
                    await tx.riskScoreHistory.create({
                        data: {
                            riskScoreId: existing.id,
                            paymentIntentId: existing.paymentIntentId,
                            paymentActorId: existing.paymentActorId,
                            phase: existing.phase,
                            context: existing.context ?? prisma_1.Prisma.DbNull,
                            score: existing.score,
                            level: existing.level,
                            amountScore: existing.amountScore,
                            velocityScore: existing.velocityScore,
                            deviceScore: existing.deviceScore,
                            ipScore: existing.ipScore,
                            locationScore: existing.locationScore,
                            actorHistoryScore: existing.actorHistoryScore,
                            rulesTriggered: existing.rulesTriggered,
                            signals: existing.signals ?? [],
                            ipAddress: existing.ipAddress,
                            country: existing.country,
                            deviceFingerprint: existing.deviceFingerprint,
                            createdAt: existing.createdAt,
                        },
                    });
                }
                const sharedFields = {
                    phase,
                    context: contextMeta,
                    score,
                    level,
                    amountScore,
                    velocityScore,
                    deviceScore,
                    ipScore,
                    locationScore,
                    actorHistoryScore,
                    rulesTriggered,
                    signals: jsonSignals,
                    ipAddress,
                    country,
                    deviceFingerprint,
                };
                await tx.riskScore.upsert({
                    where: { paymentIntentId },
                    update: sharedFields,
                    create: {
                        paymentIntentId,
                        paymentActorId,
                        ...sharedFields,
                    },
                });
            });
        });
    }
    // ==================== MAIN SCORING FUNCTION ====================
    static async calculateRiskScore(input, shardingKey) {
        if (process.env.NODE_ENV !== "production" &&
            this.isSyntheticTraffic(input.userAgent)) {
            logger_1.Logger.info("Synthetic load-test traffic detected — risk scoring bypassed", {
                paymentIntentId: input.paymentIntentId,
                userAgent: input.userAgent,
            });
            return {
                score: 0,
                level: "LOW",
                recommendation: "APPROVE",
                signals: [
                    {
                        factor: "synthetic_load_test_traffic",
                        weight: 1.0,
                        score: 0,
                        description: "Request identified as synthetic load-test traffic (k6); risk scoring bypassed",
                        severity: "low",
                    },
                ],
                summary: { total_signals: 1, critical_signals: 0, high_signals: 0 },
                rulesTriggered: [],
            };
        }
        if (this.redis) {
            try {
                system_flag_guard_1.SystemFlagGuard.ensureRiskEngineEnabled();
            }
            catch (error) {
                logger_1.Logger.warn("Risk engine disabled - returning default risk assessment", { paymentIntentId: input.paymentIntentId, context: input.context });
                return {
                    score: 50,
                    level: "MEDIUM",
                    recommendation: "REVIEW",
                    signals: [
                        {
                            factor: "risk_engine_disabled",
                            weight: 1.0,
                            score: 50,
                            description: "Risk engine is temporarily disabled",
                            severity: "medium",
                        },
                    ],
                    summary: { total_signals: 1, critical_signals: 0, high_signals: 0 },
                    rulesTriggered: ["RISK_ENGINE_DISABLED"],
                };
            }
        }
        if (!this.shardRouter)
            throw new Error("RiskScoringService not initialized with ShardRouter");
        const now = new Date();
        return this.shardRouter.executeScoped(shardingKey, async (db) => {
            const [context, velocityCounts] = await Promise.all([
                this.loadRiskContext(db, input.paymentActorId, input.deviceFingerprint, input.ipAddress),
                input.paymentActorId
                    ? this.loadVelocityCounts(db, input.paymentActorId, now)
                    : Promise.resolve(null),
            ]);
            const [amountSignals, velocitySignals, deviceSignals, ipSignals, locationSignals, actorSignals,] = await Promise.all([
                this.scoreAmountWithExplanation(input.amount, input.currency, context),
                Promise.resolve(this.scoreVelocityFromCounts(velocityCounts)),
                Promise.resolve(this.scoreDeviceWithExplanation(input.deviceFingerprint, context)),
                this.scoreIPWithExplanation(input.ipAddress, context),
                Promise.resolve(this.scoreLocationWithExplanation(input.country, input.merchantCountry)),
                Promise.resolve(this.scoreActorHistoryWithExplanation(context)),
            ]);
            const signals = [
                ...amountSignals,
                ...velocitySignals,
                ...deviceSignals,
                ...ipSignals,
                ...locationSignals,
                ...actorSignals,
            ];
            const score = Math.round(signals.reduce((total, signal) => total + signal.score * signal.weight, 0));
            const hardBlockSignal = signals.find((s) => this.HARD_BLOCK_FACTORS.has(s.factor));
            let level;
            if (hardBlockSignal) {
                level = "BLOCKED";
                logger_1.Logger.warn("Risk hard-override triggered", {
                    paymentIntentId: input.paymentIntentId,
                    factor: hardBlockSignal.factor,
                    weightedScore: score,
                });
            }
            else if (score < this.THRESHOLDS.LOW)
                level = "LOW";
            else if (score < this.THRESHOLDS.MEDIUM)
                level = "MEDIUM";
            else if (score < this.THRESHOLDS.HIGH)
                level = "HIGH";
            else
                level = "BLOCKED";
            let recommendation;
            if (input.context === "INTENT") {
                if (level === "BLOCKED" || score > 90)
                    recommendation = "DECLINE";
                else if (level === "HIGH" || score > 70)
                    recommendation = "REVIEW";
                else
                    recommendation = "APPROVE";
            }
            else {
                if (level === "BLOCKED" || score > 90)
                    recommendation = "DECLINE";
                else if (level === "HIGH")
                    recommendation = "REVIEW";
                else
                    recommendation = "APPROVE";
            }
            const summary = {
                total_signals: signals.length,
                critical_signals: signals.filter((s) => s.severity === "critical")
                    .length,
                high_signals: signals.filter((s) => s.severity === "high").length,
            };
            const sortedSignals = signals.sort((a, b) => {
                const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
                if (severityOrder[a.severity] !== severityOrder[b.severity]) {
                    return severityOrder[a.severity] - severityOrder[b.severity];
                }
                return b.score - a.score;
            });
            const rulesTriggered = sortedSignals
                .filter((s) => s.severity === "high" || s.severity === "critical")
                .map((s) => s.factor.toUpperCase());
            const amountScore = Math.round(amountSignals.reduce((sum, s) => sum + s.score, 0));
            const velocityScore = Math.round(velocitySignals.reduce((sum, s) => sum + s.score, 0));
            const deviceScore = Math.round(deviceSignals.reduce((sum, s) => sum + s.score, 0));
            const ipScore = Math.round(ipSignals.reduce((sum, s) => sum + s.score, 0));
            const locationScore = Math.round(locationSignals.reduce((sum, s) => sum + s.score, 0));
            const actorHistoryScore = Math.round(actorSignals.reduce((sum, s) => sum + s.score, 0));
            const contextMeta = {
                source: "heuristic_v0",
                reason: input.context === "INTENT" ? "pre_authorization" : "post_settlement",
            };
            const jsonSignals = sortedSignals.map(toRiskSignalJSON);
            // persistence is fire-and-forget. calculateRiskScore returns
            // the in-memory result immediately; the DB write happens in the background
            this.persistRiskScore(shardingKey, input.paymentIntentId, input.paymentActorId, contextMeta, score, level, amountScore, velocityScore, deviceScore, ipScore, locationScore, actorHistoryScore, rulesTriggered, jsonSignals, input.ipAddress, input.country, input.deviceFingerprint, input.context).catch((err) => logger_1.Logger.error("Failed to persist risk score", {
                paymentIntentId: input.paymentIntentId,
                error: err.message,
            }));
            return {
                score,
                level,
                recommendation,
                signals: sortedSignals,
                summary,
                rulesTriggered,
            };
        });
    }
    // ==================== AMOUNT RISK WITH EXPLANATION ====================
    static async scoreAmountWithExplanation(amount, currency, context) {
        const signals = [];
        const rate = await this.getRate(currency);
        const normalizedAmount = amount / rate;
        if (normalizedAmount >= 10000) {
            signals.push({
                factor: "large_amount",
                weight: this.WEIGHTS.AMOUNT,
                score: 90,
                description: `Transaction amount €${normalizedAmount.toFixed(2)} is very large`,
                severity: "critical",
            });
        }
        else if (normalizedAmount >= 2000) {
            signals.push({
                factor: "elevated_amount",
                weight: this.WEIGHTS.AMOUNT,
                score: 75,
                description: `Transaction amount €${normalizedAmount.toFixed(2)} is elevated`,
                severity: "high",
            });
        }
        else if (normalizedAmount >= 500) {
            signals.push({
                factor: "moderate_amount",
                weight: this.WEIGHTS.AMOUNT,
                score: 50,
                description: `Transaction amount €${normalizedAmount.toFixed(2)} is moderate`,
                severity: "medium",
            });
        }
        else {
            signals.push({
                factor: "normal_amount",
                weight: this.WEIGHTS.AMOUNT,
                score: 10,
                description: `Transaction amount €${normalizedAmount.toFixed(2)} is within normal range`,
                severity: "low",
            });
        }
        if (context.actor && context.succeededIntents.length > 0) {
            const avgPastAmount = context.succeededIntents.reduce((sum, pi) => sum + Number(pi.amount), 0) / context.succeededIntents.length;
            const spike = amount / avgPastAmount;
            if (spike > 5) {
                signals.push({
                    factor: "amount_spike_extreme",
                    weight: this.WEIGHTS.AMOUNT * 0.5,
                    score: 85,
                    description: `Amount is ${spike.toFixed(1)}x higher than user's average (€${avgPastAmount.toFixed(2)})`,
                    severity: "critical",
                });
            }
            else if (spike > 3) {
                signals.push({
                    factor: "amount_spike_high",
                    weight: this.WEIGHTS.AMOUNT * 0.3,
                    score: 60,
                    description: `Amount is ${spike.toFixed(1)}x higher than user's average (€${avgPastAmount.toFixed(2)})`,
                    severity: "high",
                });
            }
        }
        return signals;
    }
    // ==================== VELOCITY RISK WITH EXPLANATION ====================
    static scoreVelocityFromCounts(counts) {
        const signals = [];
        if (!counts) {
            signals.push({
                factor: "unknown_actor",
                weight: this.WEIGHTS.VELOCITY,
                score: 40,
                description: "First time user - no payment history",
                severity: "medium",
            });
            return signals;
        }
        const { hourCount, dayCount } = counts;
        // Escalating tiers instead of one flat "90" for anything >= 5/hr.
        // A script doing 80+ attempts/hr is categorically different from
        // someone retrying a declined card 5 times.
        if (hourCount >= 30) {
            signals.push({
                factor: "extreme_velocity_hour",
                weight: this.WEIGHTS.VELOCITY,
                score: 100,
                description: `${hourCount} payment attempts in the last hour — pattern consistent with scripted/automated abuse`,
                severity: "critical",
            });
        }
        else if (hourCount >= 10) {
            signals.push({
                factor: "very_high_velocity_hour",
                weight: this.WEIGHTS.VELOCITY,
                score: 95,
                description: `${hourCount} payment attempts in the last hour`,
                severity: "critical",
            });
        }
        else if (hourCount >= 5) {
            signals.push({
                factor: "high_velocity_hour",
                weight: this.WEIGHTS.VELOCITY,
                score: 90,
                description: `${hourCount} payment attempts in the last hour`,
                severity: "critical",
            });
        }
        else if (hourCount >= 3) {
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
        }
        else if (dayCount >= 5) {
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
    static scoreDeviceWithExplanation(fingerprint, context) {
        const signals = [];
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
        if (!context.actor) {
            signals.push({
                factor: "unverified_device",
                weight: this.WEIGHTS.DEVICE,
                score: 40,
                description: "Device not verified for this actor",
                severity: "medium",
            });
            return signals;
        }
        const actorDevice = context.device;
        if (!actorDevice) {
            signals.push({
                factor: "new_device_for_actor",
                weight: this.WEIGHTS.DEVICE,
                score: 50,
                description: "Device not seen before for this user",
                severity: "high",
            });
            return signals;
        }
        const deviceAge = Date.now() - actorDevice.device.firstSeenAt.getTime();
        const daysSinceFirstSeen = deviceAge / (1000 * 60 * 60 * 24);
        const confidenceScore = Math.max(5, 50 * (1 - actorDevice.confidence));
        signals.push({
            factor: "known_device_for_actor",
            weight: this.WEIGHTS.DEVICE,
            score: confidenceScore,
            description: `Device seen before for this user with confidence ${actorDevice.confidence}`,
            severity: actorDevice.confidence > 0.8 ? "low" : "medium",
        });
        if (daysSinceFirstSeen < 1) {
            signals.push({
                factor: "very_new_device",
                weight: this.WEIGHTS.DEVICE,
                score: 50,
                description: "Device first seen less than 24 hours ago",
                severity: "high",
            });
        }
        else if (daysSinceFirstSeen < 7) {
            signals.push({
                factor: "recent_device",
                weight: this.WEIGHTS.DEVICE,
                score: 30,
                description: `Device first seen ${Math.floor(daysSinceFirstSeen)} days ago`,
                severity: "medium",
            });
        }
        else {
            signals.push({
                factor: "established_device",
                weight: this.WEIGHTS.DEVICE,
                score: 10,
                description: `Device first seen ${Math.floor(daysSinceFirstSeen)} days ago`,
                severity: "low",
            });
        }
        if (actorDevice.device.isTrusted) {
            signals.push({
                factor: "trusted_device",
                weight: this.WEIGHTS.DEVICE,
                score: 5,
                description: "Device is marked trusted for this user",
                severity: "low",
            });
        }
        return signals;
    }
    // ==================== IP RISK WITH EXPLANATION ====================
    static async scoreIPWithExplanation(ipAddress, context) {
        const signals = [];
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
        if (this.isPrivateOrLoopback(ipAddress)) {
            signals.push({
                factor: "clean_ip",
                weight: this.WEIGHTS.IP,
                score: 30,
                description: "IP address appears clean, no history",
                severity: "low",
            });
            return signals;
        }
        let rep;
        try {
            rep = await ipreputation_1.IPReputationService.checkIP(ipAddress, {
                waitForResult: false,
                timeoutMs: 500,
            });
        }
        catch (err) {
            logger_1.Logger.warn("IP reputation check threw unexpectedly", {
                ipAddress,
                error: err.message,
            });
            signals.push({
                factor: "ip_reputation_unavailable",
                weight: this.WEIGHTS.IP,
                score: 30,
                description: "IP reputation check unavailable",
                severity: "medium",
            });
            return signals;
        }
        if (rep.isTor) {
            signals.push({
                factor: "tor_network",
                weight: this.WEIGHTS.IP,
                score: 95,
                description: "Connection through Tor network detected",
                severity: "critical",
            });
        }
        else if (rep.isVPN || rep.isProxy) {
            signals.push({
                factor: "vpn_proxy",
                weight: this.WEIGHTS.IP,
                score: 80,
                description: "VPN or proxy connection detected",
                severity: "critical",
            });
        }
        else if (rep.isDatacenter) {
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
        }
        else if (rep.abuseConfidence > 50) {
            signals.push({
                factor: "abuse_reports",
                weight: this.WEIGHTS.IP * 0.3,
                score: 60,
                description: `IP has ${rep.abuseConfidence}% abuse confidence`,
                severity: "high",
            });
        }
        if (context.ipSuccessCount >= 5) {
            signals.push({
                factor: "known_good_ip",
                weight: this.WEIGHTS.IP * 0.3,
                score: 10,
                description: `IP has ${context.ipSuccessCount} successful payments`,
                severity: "low",
            });
        }
        else if (context.ipSuccessCount >= 1) {
            signals.push({
                factor: "some_history",
                weight: this.WEIGHTS.IP * 0.2,
                score: 25,
                description: `IP has ${context.ipSuccessCount} successful payment(s)`,
                severity: "low",
            });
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
    static scoreLocationWithExplanation(customerCountry, merchantCountry) {
        const signals = [];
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
        if (merchantCountry && customerCountry !== merchantCountry) {
            signals.push({
                factor: "country_mismatch",
                weight: this.WEIGHTS.LOCATION,
                score: 30,
                description: `Customer in ${customerCountry}, merchant in ${merchantCountry}`,
                severity: "medium",
            });
        }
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
    static scoreActorHistoryWithExplanation(context) {
        const signals = [];
        if (!context.actor) {
            signals.push({
                factor: "no_history",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 40,
                description: "No payment history - first transaction",
                severity: "medium",
            });
            return signals;
        }
        if (context.actor.isBlocked) {
            signals.push({
                factor: "blocked_actor",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 100,
                description: `User blocked: ${context.actor.blockReason || "Policy violation"}`,
                severity: "critical",
            });
            return signals;
        }
        const recentPayments = context.allRecentIntents.filter((pi) => pi.transaction);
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
        const successCount = recentPayments.filter((pi) => pi.transaction?.status === "SUCCEEDED").length;
        const successRate = successCount / recentPayments.length;
        if (successRate < 0.3) {
            signals.push({
                factor: "low_success_rate",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 85,
                description: `Only ${Math.round(successRate * 100)}% of past payments succeeded`,
                severity: "critical",
            });
        }
        else if (successRate < 0.5) {
            signals.push({
                factor: "moderate_success_rate",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 60,
                description: `${Math.round(successRate * 100)}% of past payments succeeded`,
                severity: "high",
            });
        }
        else if (successRate < 0.7) {
            signals.push({
                factor: "decent_success_rate",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: 40,
                description: `${Math.round(successRate * 100)}% of past payments succeeded`,
                severity: "medium",
            });
        }
        if (context.actor.transactionCount >= 10 && successRate > 0.9) {
            signals.push({
                factor: "trusted_actor",
                weight: this.WEIGHTS.ACTOR_HISTORY * 0.5,
                score: 5,
                description: `Trusted user: ${context.actor.transactionCount} successful payments`,
                severity: "low",
            });
        }
        if (signals.length === 0) {
            signals.push({
                factor: "normal_history",
                weight: this.WEIGHTS.ACTOR_HISTORY,
                score: Math.min(context.actor.riskScore, 50),
                description: `User has ${context.actor.transactionCount} payment(s) on record`,
                severity: "low",
            });
        }
        return signals;
    }
}
exports.RiskScoringService = RiskScoringService;
RiskScoringService.THRESHOLDS = {
    LOW: 30,
    MEDIUM: 60,
    HIGH: 80,
};
RiskScoringService.WEIGHTS = {
    AMOUNT: 0.2,
    VELOCITY: 0.25,
    DEVICE: 0.15,
    IP: 0.15,
    LOCATION: 0.1,
    ACTOR_HISTORY: 0.15,
};
RiskScoringService.HARD_BLOCK_FACTORS = new Set([
    "extreme_velocity_hour",
    "blocked_actor",
    "tor_network",
]);
// ==================== RISK RESULT BUILDER ====================
function buildRiskExplanation(riskScore) {
    const signals = [];
    if (riskScore.amountScore > 0) {
        signals.push({
            factor: "amount_risk",
            weight: 0.2,
            score: riskScore.amountScore,
            description: `Transaction amount contributed ${riskScore.amountScore} points`,
            severity: riskScore.amountScore > 70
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
            severity: riskScore.velocityScore > 70
                ? "critical"
                : riskScore.velocityScore > 40
                    ? "high"
                    : "medium",
        });
    }
    return {
        score: riskScore.score,
        level: riskScore.level,
        recommendation: riskScore.level === "BLOCKED"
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
        rulesTriggered: riskScore.rulesTriggered || [],
    };
}
