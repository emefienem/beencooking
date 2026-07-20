import crypto from "crypto";
import {
  Currency,
  Environment,
  PaymentIntentStatus,
  PaymentMethod,
  Prisma,
  RiskLevel,
} from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { KafkaProducer } from "../kafka/producer";
import {
  AuditLogger,
  Logger,
  PaymentLogger,
  SecurityLogger,
} from "@shared/logger/logger";
import { RiskScoringService } from "../risk/risk.service";
// import { WebhookService } from "@shared/domain/webhook/webhook.service";
import { velocityCheckService } from "../cache/velocity-check";
import ipinfo from "ipinfo";
import { CacheService } from "../cache/cache.service";
import { PaymentActorService } from "./payment.actor.service";
import {
  CreatePaymentIntentInput,
  PaymentFailureCode,
  PublicPaymentIntentDTO,
} from "../types/payment.types";
import { buildMerchantContext } from "@shared/domain/merchant/merchant.context.factory";
import { PaymentRouter } from "@shared/domain/payments/payment.router";
import { EnvironmentResolver } from "@shared/domain/environment/environment.resolver";
import { MerchantMode } from "@shared/domain/environment/merchant.mode";
import { LimitedModeGuard } from "@shared/domain/environment/limited.mode.guard";
import { SupportedCountry } from "@shared/domain/country/country.config";
import { inferDeviceType } from "@shared/utils/helper";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
import { IPReputationService } from "../risk/ipreputation";

export class PaymentService {
  private static readonly FEE_PERCENTAGE = 0.029;
  private static readonly FEE_FIXED = 0.3;
  private static readonly INTENT_EXPIRY_MINUTES = 60;
  private cacheService: CacheService;
  private actorService: PaymentActorService;

  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
    private kafka: KafkaProducer,
  ) {
    this.cacheService = new CacheService(redis, shardRouter);
    this.actorService = new PaymentActorService(shardRouter, redis);
  }

  private getMerchantCurrency(
    merchant: {
      liveCurrency: string;
      testCurrency: string;
    },
    environment: Environment,
  ): string {
    return environment === "LIVE"
      ? merchant.liveCurrency
      : merchant.testCurrency;
  }

  /** get balance for specific environment */
  private getBalanceField(
    environment: Environment,
  ): "liveBalance" | "testBalance" {
    return environment === "LIVE" ? "liveBalance" : "testBalance";
  }

  /**
   * Link device to actor - optimized with batching and caching
   */
  private async linkDeviceToActor(
    paymentActorId: string,
    fingerprint: string,
    shardingKey: string,
    userAgent?: string,
  ): Promise<void> {
    // try to get device from cache first
    const deviceCacheKey = `device:${fingerprint}`;
    const cachedDevice = await this.redis.getCache<any>(deviceCacheKey);

    let device;
    if (cachedDevice) {
      device = cachedDevice;
      Logger.debug("Device cache hit", { fingerprint, deviceId: device.id });
    } else {
      // device not in cache, get from DB
      device = await this.shardRouter.executeScoped(shardingKey, async (db) => {
        let found = await db.actorDevice.findUnique({
          where: { fingerprint },
        });

        if (!found) {
          found = await db.actorDevice.create({
            data: {
              fingerprint,
              deviceType: inferDeviceType(userAgent),
              firstSeenAt: new Date(),
              lastSeenAt: new Date(),
            },
          });
        } else {
          // update last seen asynchronously
          db.actorDevice
            .update({
              where: { fingerprint },
              data: { lastSeenAt: new Date() },
            })
            .catch(() => {});
        }

        return found;
      });

      // cache device for 1 hour
      await this.redis.cache(deviceCacheKey, device, 3600);
    }

    // check link existence using Redis set
    const linkKey = `device:link:${paymentActorId}:${device.id}`;
    const linkExists = await this.redis.get(linkKey);

    if (linkExists) {
      // link exists, update confidence asynchronously
      this.updateDeviceConfidenceAsync(shardingKey, paymentActorId, device.id);
      return;
    }

    // create link
    const existingLink = await this.shardRouter.executeScoped(
      shardingKey,
      async (db) => {
        return db.paymentActorDevice.findFirst({
          where: {
            paymentActorId,
            actorDeviceId: device.id,
          },
        });
      },
    );

    if (!existingLink) {
      await this.shardRouter.executeScoped(shardingKey, async (db) => {
        await db.paymentActorDevice.create({
          data: {
            paymentActorId,
            actorDeviceId: device.id,
            confidence: 0.5,
            linkedAt: new Date(),
          },
        });
      });

      // cache the link
      await this.redis.cache(linkKey, "exists", 3600);
    } else {
      // update confidence
      await this.shardRouter.executeScoped(shardingKey, async (db) => {
        const newConfidence = Math.min(existingLink.confidence + 0.1, 1.0);
        await db.paymentActorDevice.update({
          where: { id: existingLink.id },
          data: { confidence: newConfidence },
        });
      });

      // Update cache
      await this.redis.cache(linkKey, "exists", 3600);
    }
  }

  /**
   * Update device confidence asynchronously
   */
  private async updateDeviceConfidenceAsync(
    shardingKey: string,
    paymentActorId: string,
    deviceId: string,
  ): Promise<void> {
    try {
      await this.shardRouter.executeScoped(shardingKey, async (db) => {
        const link = await db.paymentActorDevice.findFirst({
          where: {
            paymentActorId,
            actorDeviceId: deviceId,
          },
        });

        if (link) {
          const newConfidence = Math.min(link.confidence + 0.1, 1.0);
          await db.paymentActorDevice.update({
            where: { id: link.id },
            data: { confidence: newConfidence },
          });
        }
      });
    } catch (error) {
      Logger.warn("Failed to update device confidence asynchronously", {
        paymentActorId,
        deviceId,
        error,
      });
    }
  }

  // ================= CREATE PAYMENT INTENT =================
  async createPaymentIntent(
    input: CreatePaymentIntentInput,
    environment: Environment,
  ) {
    const {
      merchantId,
      amount,
      description,
      ipAddress,
      deviceFingerprint,
      userAgent,
      bankAccountNumber,
      senderName,
      merchantCustomerRef,
      metadata,
    } = input;

    // --- perf instrumentation ---
    const start = performance.now();

    await SystemFlagGuard.checkFlags(["maintenance", "payments"]);

    const [merchantUserId, customerCountry] = await Promise.all([
      this.cacheService.getMerchantUserId(merchantId),
      this.getCachedCountryFromIP(ipAddress),
    ]);

    if (!merchantUserId) throw new Error(`Merchant not found: ${merchantId}`);

    const { id: paymentActorId, isNew: isNewActor } =
      await this.actorService.findOrCreatePaymentActor(
        {
          deviceFingerprint,
          ipAddress,
          bankAccountNumber,
          senderName,
          country: customerCountry,
          userAgent,
        },
        merchantUserId,
      );

    if (deviceFingerprint) {
      this.linkDeviceToActor(
        paymentActorId,
        deviceFingerprint,
        merchantUserId,
        userAgent,
      ).catch((err) =>
        Logger.warn("Device link failed", {
          paymentActorId,
          error: err.message,
        }),
      );
    }

    const quickRisk = this.quickRiskEstimate(amount, customerCountry);

    const paymentIntent = await this.shardRouter.executeScoped(
      merchantUserId,
      async (db) => {
        const tScope0 = performance.now();

        const merchant = await this.cacheService.getMerchant(merchantId);

        if (!merchant) throw new Error(`Merchant not found: ${merchantId}`);

        const merchantMode = EnvironmentResolver.resolve(merchant);
        if (merchantMode === MerchantMode.SUSPENDED) {
          throw new Error("This account is suspended");
        }

        if (environment === "LIVE") {
          if (!merchant.isVerified) {
            throw new Error("Live payments require KYC approval");
          }
          if (merchantMode === MerchantMode.TEST) {
            throw new Error(
              "This account is in test mode. Complete KYC to process live payments",
            );
          }
        }

        const currency = this.getMerchantCurrency(
          merchant,
          environment,
        ) as Currency;
        const merchantContext = buildMerchantContext(merchant);

        const tierLimit = await this.cacheService.getTierLimit(
          merchantContext.tier,
        );

        const velocityLimit = await this.cacheService.getVelocityLimit(
          merchantContext.tier,
        );

        if (!tierLimit || !velocityLimit) {
          throw new Error(`Limits not found for tier: ${merchant.tier}`);
        }

        if (amount > Number(tierLimit.maxAmount)) {
          throw new Error(
            `Amount ${amount} exceeds tier limit ${tierLimit.maxAmount}`,
          );
        }

        const stats = await this.cacheService.getCachedVelocityStats(
          merchantId,
          environment,
          () =>
            velocityCheckService.getVelocityStats(db, merchantId, environment),
        );

        const velocityCheck = velocityCheckService.checkAgainstLimits(
          stats,
          amount,
          velocityLimit,
          environment,
        );

        if (!velocityCheck.allowed)
          throw new Error(velocityCheck.reason || "Velocity limit exceeded");

        const expiresAt = new Date(
          Date.now() + PaymentService.INTENT_EXPIRY_MINUTES * 60000,
        );

        const intent = await db.paymentIntent.create({
          data: {
            merchantId,
            paymentActorId,
            merchantCustomerRef,
            amount: new Decimal(amount),
            currency,
            description: description || "",
            metadata: metadata ?? {},
            status: PaymentIntentStatus.REQUIRES_CONFIRMATION,
            environment,
            expiresAt,
          },
        });

        AuditLogger.audit("payment.intent.created", {
          actor: merchant.businessName,
          actorType: "MERCHANT",
          merchantId,
          amount,
          currency,
          environment,
          expiresAt,
        });

        return intent;
      },
    );

    this.redis
      .set(`payment:intent:${paymentIntent.id}`, merchantUserId, 86400)
      .catch((err) =>
        Logger.warn("Failed to cache payment intent locator", {
          paymentIntentId: paymentIntent.id,
          error: err.message,
        }),
      );

    const flags = {
      risk: SystemFlagGuard.isRiskEngineEnabled(),
      webhooks: SystemFlagGuard.isWebhooksEnabled(),
    };

    this.runBackgroundPostCreate(
      paymentIntent.id,
      paymentActorId,
      merchantUserId,
      merchantId,
      amount,
      paymentIntent.currency,
      environment,
      flags,
      ipAddress,
      customerCountry,
      deviceFingerprint,
      merchantCustomerRef,
    ).catch((err) =>
      Logger.error("post-create background work failed", {
        intentId: paymentIntent.id,
        err: err.message,
      }),
    );

    Logger.info("createPaymentIntent perf", {
      paymentIntentId: paymentIntent.id,
      durationMs: Math.round(performance.now() - start),
    });

    return {
      id: paymentIntent.id,
      amount: paymentIntent.amount,
      currency: paymentIntent.currency,
      status: paymentIntent.status,
      environment: paymentIntent.environment,
      riskAnalysis: quickRisk,
      expiresAt: paymentIntent.expiresAt,
    };
  }

  private quickRiskEstimate(amount: number, country?: SupportedCountry) {
    let score: number;

    if (amount >= 200000) {
      score = 60;
    } else if (amount >= 50000) {
      score = 30;
    } else {
      score = 10;
    }

    let level: RiskLevel;

    if (score >= 80) {
      level = RiskLevel.HIGH;
    } else if (score >= 60) {
      level = RiskLevel.MEDIUM;
    } else {
      level = RiskLevel.LOW;
    }

    return {
      score,
      level,
      recommendation: "APPROVE" as const,
      signals: [],
    };
  }

  private async runBackgroundPostCreate(
    paymentIntentId: string,
    paymentActorId: string,
    merchantUserId: string,
    merchantId: string,
    amount: number,
    currency: Currency,
    environment: Environment,
    flags: { risk: boolean; webhooks: boolean },
    ipAddress?: string,
    country?: SupportedCountry,
    deviceFingerprint?: string,
    merchantCustomerRef?: string,
  ) {
    const promises: Promise<unknown>[] = [];

    if (flags.risk) {
      promises.push(
        RiskScoringService.calculateRiskScore(
          {
            context: "INTENT",
            paymentIntentId,
            paymentActorId,
            amount,
            currency,
            ipAddress,
            country,
            deviceFingerprint,
          },
          merchantUserId,
        ),
      );
    }

    if (flags.webhooks && this.kafka) {
      promises.push(
        this.kafka.publishPaymentIntentCreated(
          paymentIntentId,
          merchantId,
          amount,
          currency,
          country,
          {
            merchantCustomerRef,
            environment,
          },
        ),
      );
    } else if (flags.webhooks) {
      Logger.warn(
        "Webhooks enabled but Kafka producer unavailable — skipping publish",
      );
    }

    await Promise.allSettled(promises);
    // risk result is now persisted by calculateRiskScore itself;
    // confirmPaymentIntent reads it fresh from DB/cache at confirm-time
  }

  // ================= CONFIRM PAYMENT =================
  async confirmPaymentIntent(
    paymentIntentId: string,
    pathEnvironment: "test" | "live",
  ) {
    const t0 = performance.now();
    const marks: Record<string, number> = {};
    const mark = (label: string) => {
      marks[label] = performance.now() - t0;
    };

    await SystemFlagGuard.checkFlags(["maintenance", "payments"]);
    mark("flagCheck");

    const lockKey = `intent:confirm:${paymentIntentId}`;
    const lock = await this.redis.acquireLock(lockKey, 30);
    mark("lockAcquire");
    if (!lock) throw new Error("Intent already locked");

    const expectedEnv: Environment =
      pathEnvironment === "live" ? "LIVE" : "TEST";
    const now = new Date();

    try {
      const updateResult = await this.shardRouter.executeGlobal(async (db) => {
        const result = await db.paymentIntent.updateMany({
          where: {
            id: paymentIntentId,
            status: PaymentIntentStatus.REQUIRES_CONFIRMATION,
            environment: expectedEnv,
            expiresAt: { gt: now },
          },
          data: {
            status: PaymentIntentStatus.PROCESSING,
            confirmedAt: now,
            processingStartedAt: now,
          },
        });
        // must return null on a miss (see executeGlobal note above), not {count: 0}
        return result.count > 0 ? result : null;
      });
      mark("conditionalUpdate");

      if (updateResult && updateResult.count > 0) {
        // we already know exactly what we wrote — no re-fetch needed.
        const updated = {
          id: paymentIntentId,
          status: PaymentIntentStatus.PROCESSING,
          confirmedAt: now,
          environment: expectedEnv,
        };

        this.shardRouter
          .executeGlobal(async (db) => {
            const row = await db.paymentIntent.findUnique({
              where: { id: paymentIntentId },
              select: { merchantId: true },
            });
            return row ?? null;
          })
          .then((row) => {
            AuditLogger.audit("payment.intent.confirmed", {
              actor: "system",
              actorType: "SYSTEM",
              paymentIntentId,
              merchantId: row?.merchantId,
              environment: expectedEnv,
            });
          })
          .catch((err) =>
            Logger.warn("Failed to audit-log payment.intent.confirmed", {
              paymentIntentId,
              error: err.message,
            }),
          );
        mark("auditDispatched");

        Logger.info("confirmPaymentIntent perf", {
          paymentIntentId,
          totalMs: Math.round(marks["auditDispatched"] * 100) / 100,
          deltasMs: {
            flagCheck: Math.round(marks["flagCheck"] * 100) / 100,
            lockAcquire:
              Math.round((marks["lockAcquire"] - marks["flagCheck"]) * 100) /
              100,
            conditionalUpdate:
              Math.round(
                (marks["conditionalUpdate"] - marks["lockAcquire"]) * 100,
              ) / 100,
            auditDispatched:
              Math.round(
                (marks["auditDispatched"] - marks["conditionalUpdate"]) * 100,
              ) / 100,
          },
          path: "happy",
        });

        return updated;
      }

      // failure path — only now pay the extra round trip to explain why.
      const intent = await this.shardRouter.executeGlobal(async (db) => {
        const candidate = await db.paymentIntent.findUnique({
          where: { id: paymentIntentId },
          select: {
            status: true,
            expiresAt: true,
            environment: true,
            merchantId: true,
            merchant: { select: { userId: true } },
          },
        });
        return candidate ?? null;
      });
      mark("failureLookup");

      if (!intent) throw new Error("Payment intent not found");

      const intentEnv = intent.environment === "LIVE" ? "live" : "test";
      if (intentEnv !== pathEnvironment) {
        throw new Error(
          `Environment mismatch: intent is ${intent.environment}, request is ${pathEnvironment.toUpperCase()}`,
        );
      }

      if (intent.expiresAt < now) {
        await this.shardRouter.executeScoped(
          intent.merchant.userId,
          async (db) => {
            await db.paymentIntent.update({
              where: { id: paymentIntentId },
              data: { status: PaymentIntentStatus.EXPIRED, expiresAt: now },
            });
          },
        );
        AuditLogger.audit("payment.intent.expired", {
          actor: "system",
          actorType: "SYSTEM",
          paymentIntentId,
          expiresAt: intent.expiresAt,
          environment: intent.environment,
        });
        throw new Error("Payment intent expired");
      }

      Logger.info("confirmPaymentIntent perf", {
        paymentIntentId,
        totalMs: Math.round(marks["failureLookup"] * 100) / 100,
        deltasMs: {
          flagCheck: Math.round(marks["flagCheck"] * 100) / 100,
          lockAcquire:
            Math.round((marks["lockAcquire"] - marks["flagCheck"]) * 100) / 100,
          conditionalUpdate:
            Math.round(
              (marks["conditionalUpdate"] - marks["lockAcquire"]) * 100,
            ) / 100,
          failureLookup:
            Math.round(
              (marks["failureLookup"] - marks["conditionalUpdate"]) * 100,
            ) / 100,
        },
        path: "failure",
      });

      throw new Error(`Payment intent already ${intent.status.toLowerCase()}`);
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  async cancelPaymentIntent(
    paymentIntentId: string,
    pathEnvironment: "test" | "live",
  ) {
    const lockKey = `intent:cancel:${paymentIntentId}`;
    const lock = await this.redis.acquireLock(lockKey, 30);
    if (!lock) throw new Error("Cancellation in progress");

    try {
      // global lookup
      const intent = await this.shardRouter.executeGlobal(async (db) => {
        const found = await db.paymentIntent.findUnique({
          where: { id: paymentIntentId },
          include: { merchant: true },
        });

        if (!found) return null;

        return {
          id: found.id,
          status: found.status,
          environment: found.environment,
          merchantId: found.merchantId,
          merchantUserId: found.merchant.userId,
        };
      });

      if (!intent) throw new Error("Payment intent not found");

      // environment validation
      const intentEnv = intent.environment === "LIVE" ? "live" : "test";
      if (intentEnv !== pathEnvironment)
        throw new Error("Environment mismatch");

      // status check
      if (!["REQUIRES_CONFIRMATION", "PROCESSING"].includes(intent.status)) {
        throw new Error(
          `Cannot cancel payment intent in status ${intent.status}`,
        );
      }

      // scoped cancellation update
      await this.shardRouter.executeScoped(
        intent.merchantUserId,
        async (db) => {
          await db.paymentIntent.update({
            where: { id: paymentIntentId },
            data: {
              status: PaymentIntentStatus.CANCELLED,
              cancelledAt: new Date(),
            },
          });
        },
      );
      AuditLogger.audit("payment.intent.cancelled", {
        actor: "customer", // Or get from request context
        actorType: "CUSTOMER",
        paymentIntentId,
        merchantId: intent.merchantId,
        status: intent.status,
      });

      // PUBLISH EVENT INSTEAD OF DIRECT WEBHOOK CALL
      const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();

      if (shouldPublishEvents) {
        try {
          await this.kafka.publishPaymentCancelled(
            paymentIntentId,
            intent.merchantId,
            {
              environment: intent.environment,
            },
          );
          Logger.info("Payment intent cancelled event published", {
            paymentIntentId: paymentIntentId,
          });
        } catch (kafkaError: any) {
          Logger.error("Failed to publish cancel payment intent event", {
            error: kafkaError.message,
            paymentIntentId: paymentIntentId,
          });
        }
      } else {
        Logger.info("Event publishing disabled - skipping", {
          paymentIntentId: paymentIntentId,
        });
      }

      return { status: PaymentIntentStatus.CANCELLED };
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  // ================= PROCESS PAYMENT =================
  // async processPayment(
  //   input: {
  //     paymentIntentId: string;
  //     paymentMethod: PaymentMethod;
  //     cardToken?: string;
  //     cardLast4?: string;
  //     cardBrand?: string;
  //     senderBankName?: string;
  //     senderAccountLast4?: string;
  //     ipAddress?: string;
  //     userAgent?: string;
  //     simulation?: {
  //       outcome?: "success" | "fail";
  //       failureCode?: PaymentFailureCode;
  //     };
  //     deviceFingerprint?: string;
  //   },
  //   pathEnvironment: "test" | "live",
  // ) {
  //   const {
  //     paymentIntentId,
  //     paymentMethod,
  //     cardToken,
  //     cardLast4,
  //     cardBrand,
  //     senderBankName,
  //     senderAccountLast4,
  //     ipAddress,
  //     userAgent,
  //     simulation,
  //     deviceFingerprint,
  //   } = input;

  //   const t0 = performance.now();
  //   const marks: Record<string, number> = {};
  //   const mark = (label: string) => {
  //     marks[label] = performance.now() - t0;
  //   };

  //   await SystemFlagGuard.checkFlags(["maintenance", "payments"]);
  //   mark("flagCheck");
  //   const lockKey = `payment:${paymentIntentId}`;
  //   const lock = await this.redis.acquireLock(lockKey, 60);
  //   mark("lockAcquire");
  //   if (!lock) throw new Error("Payment already processing");

  //   try {
  //     const paymentIntent = await this.shardRouter.executeGlobal(async (db) => {
  //       const found = await db.paymentIntent.findUnique({
  //         where: { id: paymentIntentId },
  //         select: {
  //           id: true,
  //           amount: true,
  //           currency: true,
  //           status: true,
  //           merchantId: true,
  //           paymentActorId: true,
  //           expiresAt: true,
  //           environment: true,
  //           merchantCustomerRef: true,
  //           merchant: {
  //             select: {
  //               id: true,
  //               userId: true,
  //               isVerified: true,
  //               kycStatus: true,
  //               liveBalance: true,
  //               testBalance: true,
  //             },
  //           },
  //           riskScore: {
  //             select: {
  //               id: true,
  //               score: true,
  //               level: true,
  //             },
  //           },
  //         },
  //       });

  //       if (!found) return null;

  //       return {
  //         ...found,
  //         merchantUserId: found.merchant.userId,
  //       };
  //     });
  //     mark("globalLookup");
  //     if (!paymentIntent) throw new Error("Payment intent not found");
  //     if (!paymentIntent.paymentActorId)
  //       throw new Error("Payment actor not found");
  //     const merchantUserId = paymentIntent.merchantUserId;

  //     const intentEnv = paymentIntent.environment === "LIVE" ? "live" : "test";

  //     if (intentEnv !== pathEnvironment) {
  //       throw new Error(
  //         `Environment mismatch: intent is ${
  //           paymentIntent.environment
  //         }, request is ${pathEnvironment.toUpperCase()}`,
  //       );
  //     }
  //     const country = await this.getCachedCountryFromIP(ipAddress);
  //     mark("countryLookup");

  //     const shouldRunRiskEngine = SystemFlagGuard.isRiskEngineEnabled();
  //     let finalRisk;

  //     if (shouldRunRiskEngine) {
  //       finalRisk = await RiskScoringService.calculateRiskScore(
  //         {
  //           context: "TRANSACTION",
  //           paymentIntentId,
  //           paymentActorId: paymentIntent.paymentActorId,
  //           amount: Number(paymentIntent.amount),
  //           currency: paymentIntent.currency,
  //           ipAddress,
  //           country,
  //           deviceFingerprint,
  //         },
  //         merchantUserId,
  //       );

  //       Logger.info("Phase 2 risk scoring completed", {
  //         paymentIntentId,
  //         riskScore: finalRisk.score,
  //         riskLevel: finalRisk.level,
  //         previousScore: paymentIntent.riskScore?.score,
  //         previousLevel: paymentIntent.riskScore?.level,
  //         isUpdate: !!paymentIntent.riskScore?.id,
  //       });

  //       AuditLogger.audit("phase2.risk.scoring.completed", {
  //         actor: "system",
  //         actorType: "SYSTEM",
  //         id: paymentIntentId,
  //         riskScore: finalRisk.score,
  //         riskLevel: finalRisk.level,
  //         previousScore: paymentIntent.riskScore?.score,
  //         previousLevel: paymentIntent.riskScore?.level,
  //         isUpdate: !!paymentIntent.riskScore?.id,
  //       });
  //     } else {
  //       Logger.warn("Risk engine disabled - skipping Phase 2 risk assessment", {
  //         paymentIntentId,
  //       });

  //       finalRisk = {
  //         score: 50,
  //         level: "MEDIUM" as RiskLevel,
  //         recommendation: "REVIEW" as const,
  //         signals: [],
  //         summary: { total_signals: 0, critical_signals: 0, high_signals: 0 },
  //         rulesTriggered: ["RISK_ENGINE_DISABLED"],
  //       };
  //     }
  //     mark("riskScoring");

  //     if (paymentIntent.status === PaymentIntentStatus.CANCELLED)
  //       throw new Error("Payment intent was cancelled");

  //     if (paymentIntent.expiresAt && paymentIntent.expiresAt < new Date()) {
  //       await this.shardRouter.executeScoped(merchantUserId, async (db) =>
  //         db.paymentIntent.update({
  //           where: { id: paymentIntentId },
  //           data: { status: PaymentIntentStatus.EXPIRED },
  //         }),
  //       );
  //       throw new Error("Payment intent has expired");
  //     }

  //     const amount = Number(paymentIntent.amount);
  //     const currency = paymentIntent.currency;
  //     const environment = paymentIntent.environment;
  //     const merchantId = paymentIntent.merchantId;
  //     const merchant = paymentIntent.merchant;
  //     const paymentActorId = paymentIntent.paymentActorId;
  //     const riskScore = finalRisk.score ?? 0;
  //     const riskLevel = finalRisk.level;

  //     const fee =
  //       amount * PaymentService.FEE_PERCENTAGE + PaymentService.FEE_FIXED;
  //     const netAmount = amount - fee;

  //     const [merchantMode, railType] = [
  //       EnvironmentResolver.resolve(merchant),
  //       PaymentRouter.route(merchant),
  //     ];
  //     if (merchantMode === MerchantMode.SUSPENDED)
  //       throw new Error("Merchant account is suspended");

  //     if (environment === "LIVE") {
  //       if (merchantMode === MerchantMode.TEST) {
  //         throw new Error("Cannot process live payments in test mode");
  //       }
  //       if (!merchant.isVerified) {
  //         throw new Error("Merchant not verified for live payments");
  //       }
  //     }

  //     if (railType === "LIMITED_REAL_RAILS" && environment === "LIVE") {
  //       const limits = await this.cacheService.getLimitedModeLimits();
  //       await LimitedModeGuard.enforce(
  //         this.shardRouter,
  //         merchantUserId,
  //         merchantId,
  //         amount,
  //         limits,
  //       );
  //     }

  //     if (environment === "LIVE" && simulation) {
  //       SecurityLogger.suspiciousActivity("LIVE simulation attempt blocked", {
  //         paymentIntentId: paymentIntentId,
  //       });

  //       throw new Error("Simulation not allowed in LIVE environment");
  //     }

  //     let gateway: any;
  //     if (environment === "TEST" && simulation) {
  //       gateway = await PaymentService.simulatePaymentGateway(
  //         amount,
  //         paymentMethod,
  //         {
  //           forceOutcome: simulation.outcome,
  //           forceFailureCode: simulation.failureCode,
  //         },
  //         riskScore,
  //       );
  //     } else if (environment === "TEST") {
  //       gateway = await PaymentService.simulatePaymentGateway(
  //         amount,
  //         paymentMethod,
  //         undefined,
  //         riskScore,
  //       );
  //     } else {
  //       // REAL rails for LIVE environment
  //       // This would be where you call your actual payment processor
  //       gateway = {
  //         success: true, // Placeholder
  //       };
  //     }
  //     mark("gatewayCall");

  //     if (!gateway) throw new Error("Payment gateway was not executed");

  //     const transactionId = crypto.randomUUID();
  //     const gatewaySucceeded = !!gateway?.success;
  //     const blocked = finalRisk.level === RiskLevel.BLOCKED;
  //     const finalStatus = blocked
  //       ? PaymentIntentStatus.FAILED
  //       : gatewaySucceeded
  //         ? PaymentIntentStatus.SUCCEEDED
  //         : PaymentIntentStatus.FAILED;
  //     const now = new Date();

  //     const result = await this.shardRouter.executeScoped(
  //       merchantUserId,
  //       async (db) =>
  //         db.$transaction(
  //           async (tx) => {
  //             // single conditional status transition — the Redis lock already
  //             // guarantees single-flight per intent, so this replaces the earlier
  //             // separate findUnique + status branching with one statement.
  //             const introUpdate = await tx.paymentIntent.updateMany({
  //               where: {
  //                 id: paymentIntentId,
  //                 status: {
  //                   in: [
  //                     PaymentIntentStatus.REQUIRES_CONFIRMATION,
  //                     PaymentIntentStatus.PROCESSING,
  //                   ],
  //                 },
  //               },
  //               data: {
  //                 status: finalStatus,
  //                 paymentMethod,
  //                 capturedAt: !blocked && gatewaySucceeded ? now : null,
  //               },
  //             });
  //             if (introUpdate.count === 0) {
  //               throw new Error("Payment intent not in a processable state");
  //             }

  //             if (blocked) {
  //               SecurityLogger.suspiciousActivity(
  //                 "Payment blocked by Phase 2 risk scoring",
  //                 {
  //                   paymentIntentId,
  //                   riskScore: finalRisk.score,
  //                   riskLevel: finalRisk.level,
  //                   recommendation: finalRisk.recommendation,
  //                   customerIp: ipAddress,
  //                 },
  //               );
  //               throw new Error("Payment blocked due to high risk");
  //             }

  //             // transaction record
  //             await tx.transaction.create({
  //               data: {
  //                 id: transactionId,
  //                 paymentIntentId,
  //                 merchantId,
  //                 paymentActorId,
  //                 amount,
  //                 fee,
  //                 netAmount,
  //                 currency,
  //                 environment,
  //                 status: finalStatus,
  //                 paymentMethod,
  //                 cardLast4:
  //                   paymentMethod === PaymentMethod.CARD ? cardLast4 : null,
  //                 cardBrand:
  //                   paymentMethod === PaymentMethod.CARD ? cardBrand : null,
  //                 cardToken:
  //                   paymentMethod === PaymentMethod.CARD ? cardToken : null,
  //                 senderBankName:
  //                   paymentMethod === PaymentMethod.BANK_TRANSFER
  //                     ? senderBankName
  //                     : null,
  //                 senderAccountMasked:
  //                   paymentMethod === PaymentMethod.BANK_TRANSFER
  //                     ? senderAccountLast4
  //                     : null,
  //                 failureReason: gatewaySucceeded
  //                   ? null
  //                   : gateway.failureReason,
  //                 failureCode: gatewaySucceeded ? null : gateway.failureCode,
  //                 ipAddress,
  //                 userAgent,
  //                 riskScore,
  //                 riskLevel,
  //                 metadata: {
  //                   riskSignals: finalRisk.signals,
  //                   riskSummary: finalRisk.summary,
  //                   riskRecommendation: finalRisk.recommendation,
  //                   scoringPhase: "phase2",
  //                   rulesTriggered: finalRisk.rulesTriggered,
  //                 } as unknown as Prisma.InputJsonValue,
  //                 createdAt: now,
  //                 processedAt: now,
  //               },
  //             });

  //             // atomic balance increment + log — only on success. No pre-read:
  //             // `increment` is atomic server-side, so balanceBefore is derived
  //             // arithmetically instead of costing a separate SELECT.
  //             if (gatewaySucceeded) {
  //               const balanceField = this.getBalanceField(environment);
  //               const updatedMerchant = await tx.merchant.update({
  //                 where: { id: merchantId },
  //                 data: {
  //                   [balanceField]: { increment: netAmount },
  //                   updatedAt: now,
  //                 },
  //                 select: { [balanceField]: true },
  //               });
  //               const balanceAfter = Number(updatedMerchant[balanceField]);
  //               const balanceBefore = balanceAfter - netAmount;

  //               await tx.balanceLog.create({
  //                 data: {
  //                   merchantId,
  //                   amount: netAmount,
  //                   balanceBefore,
  //                   balanceAfter,
  //                   environment,
  //                   reason: `Payment received - Transaction ${transactionId}`,
  //                   createdAt: now,
  //                 },
  //               });
  //             }

  //             return {
  //               transactionId,
  //               status: finalStatus as "SUCCEEDED" | "FAILED",
  //               environment,
  //               amount,
  //               fee,
  //               netAmount,
  //             };
  //           },
  //           { maxWait: 10000, timeout: 15000 },
  //         ),
  //     );
  //     mark("dbTransaction");

  //     if (paymentActorId) {
  //       this.actorService
  //         .updateActorMetrics(
  //           merchantUserId,
  //           paymentActorId,
  //           amount,
  //           riskScore,
  //           gateway.success,
  //         )
  //         .catch((err) =>
  //           Logger.error("Failed to update actor metrics", {
  //             error: err.message,
  //             paymentActorId,
  //           }),
  //         );
  //     }

  //     AuditLogger.audit("payment.processed.success", {
  //       actor: "system",
  //       actorType: "SYSTEM",
  //       transactionId: result.transactionId,
  //       status: result.status,
  //       environment: result.environment,
  //       amount: result.amount,
  //     });

  //     PaymentLogger.paymentCompleted(
  //       paymentIntentId,
  //       result.transactionId,
  //       result.amount,
  //     );

  //     this.publishPaymentEventAsync(
  //       gateway,
  //       result,
  //       paymentIntentId,
  //       merchantId,
  //       paymentMethod,
  //       paymentIntent.merchantCustomerRef,
  //       currency,
  //       now,
  //     ).catch((err) =>
  //       Logger.error("Payment event publish dispatch failed", {
  //         error: err.message,
  //       }),
  //     );
  //     mark("backgroundDispatched");

  //     Logger.info("processPayment perf", {
  //       paymentIntentId,
  //       totalMs: Math.round(marks["backgroundDispatched"] * 100) / 100,
  //       deltasMs: {
  //         flagCheck: Math.round(marks["flagCheck"] * 100) / 100,
  //         lockAcquire:
  //           Math.round((marks["lockAcquire"] - marks["flagCheck"]) * 100) / 100,
  //         globalLookup:
  //           Math.round((marks["globalLookup"] - marks["lockAcquire"]) * 100) /
  //           100,
  //         countryLookup:
  //           Math.round((marks["countryLookup"] - marks["globalLookup"]) * 100) /
  //           100,
  //         riskScoring:
  //           Math.round((marks["riskScoring"] - marks["countryLookup"]) * 100) /
  //           100,
  //         gatewayCall:
  //           Math.round((marks["gatewayCall"] - marks["riskScoring"]) * 100) /
  //           100,
  //         dbTransaction:
  //           Math.round((marks["dbTransaction"] - marks["gatewayCall"]) * 100) /
  //           100,
  //         backgroundDispatched:
  //           Math.round(
  //             (marks["backgroundDispatched"] - marks["dbTransaction"]) * 100,
  //           ) / 100,
  //       },
  //     });

  //     const isLive = result.environment === "LIVE";

  //     const safeResult = {
  //       ...result,
  //       failureReason:
  //         result.status === "FAILED"
  //           ? isLive
  //             ? "Payment could not be completed"
  //             : gateway.failureReason
  //           : null,
  //       failureCode:
  //         result.status === "FAILED"
  //           ? isLive
  //             ? PaymentFailureCode.GATEWAY_ERROR
  //             : gateway.failureCode
  //           : null,
  //     };
  //     return safeResult;
  //   } catch (error: any) {
  //     Logger.error("Payment processing failed", {
  //       paymentIntentId,
  //       error: error.message,
  //       stack: error.stack,
  //     });

  //     throw error;
  //   } finally {
  //     await this.redis.releaseLock(lockKey, lock);
  //   }
  // }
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
      simulation?: {
        outcome?: "success" | "fail";
        failureCode?: PaymentFailureCode;
      };
      deviceFingerprint?: string;
    },
    pathEnvironment: "test" | "live",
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
      simulation,
      deviceFingerprint,
    } = input;

    const t0 = performance.now();
    const marks: Record<string, number> = {};
    const mark = (label: string) => {
      marks[label] = performance.now() - t0;
    };

    await SystemFlagGuard.checkFlags(["maintenance", "payments"]);
    mark("flagCheck");
    const lockKey = `payment:${paymentIntentId}`;
    const lock = await this.redis.acquireLock(lockKey, 60);
    mark("lockAcquire");
    if (!lock) throw new Error("Payment already processing");

    try {
      // Parallelize: locator lookup + country lookup are independent of
      // each other, so no reason to pay their cost sequentially.
      const [cachedMerchantUserId, country] = await Promise.all([
        this.redis.get(`payment:intent:${paymentIntentId}`),
        this.getCachedCountryFromIP(ipAddress),
      ]);
      mark("countryAndLocatorLookup");

      const selectShape = {
        id: true,
        amount: true,
        currency: true,
        status: true,
        merchantId: true,
        paymentActorId: true,
        expiresAt: true,
        environment: true,
        merchantCustomerRef: true,
        merchant: {
          select: {
            id: true,
            userId: true,
            isVerified: true,
            kycStatus: true,
            liveBalance: true,
            testBalance: true,
          },
        },
        riskScore: {
          select: {
            id: true,
            score: true,
            level: true,
          },
        },
      } as const;

      let paymentIntent: any = null;

      if (cachedMerchantUserId) {
        // Fast path: we know the shard, go straight there — no executeGlobal
        // shard scan needed.
        paymentIntent = await this.shardRouter.executeScoped(
          cachedMerchantUserId,
          async (db) => {
            const found = await db.paymentIntent.findUnique({
              where: { id: paymentIntentId },
              select: selectShape,
            });
            if (!found) return null;
            return { ...found, merchantUserId: found.merchant.userId };
          },
        );

        if (!paymentIntent) {
          // Locator was stale/wrong (shouldn't normally happen since
          // merchantUserId never changes for a given intent, but guards
          // against cache corruption or a bug) — fall through below.
          Logger.warn(
            "Cached payment intent locator was stale, falling back to global lookup",
            { paymentIntentId, cachedMerchantUserId },
          );
        }
      }

      if (!paymentIntent) {
        // Fallback: cache miss or stale locator — authoritative scan, then
        // re-cache so subsequent requests for this intent hit the fast path.
        paymentIntent = await this.shardRouter.executeGlobal(async (db) => {
          const found = await db.paymentIntent.findUnique({
            where: { id: paymentIntentId },
            select: selectShape,
          });
          if (!found) return null;
          return { ...found, merchantUserId: found.merchant.userId };
        });

        if (paymentIntent) {
          this.redis
            .set(
              `payment:intent:${paymentIntentId}`,
              paymentIntent.merchantUserId,
              86400,
            )
            .catch((err) =>
              Logger.warn("Failed to re-cache payment intent locator", {
                paymentIntentId,
                error: err.message,
              }),
            );
        }
      }
      mark("globalLookup");

      if (!paymentIntent) throw new Error("Payment intent not found");
      if (!paymentIntent.paymentActorId)
        throw new Error("Payment actor not found");

      const merchantAllowed = await this.redis.checkRateLimit(
        `rate:merchant:${paymentIntent.merchantId}:${pathEnvironment}:process`,
        1000,
        60,
      );

      if (!merchantAllowed) throw new Error("Merchant rate limit exceeded");

      const merchantUserId = paymentIntent.merchantUserId;

      const intentEnv = paymentIntent.environment === "LIVE" ? "live" : "test";

      if (intentEnv !== pathEnvironment) {
        throw new Error(
          `Environment mismatch: intent is ${
            paymentIntent.environment
          }, request is ${pathEnvironment.toUpperCase()}`,
        );
      }

      // country was already resolved above, in parallel with the locator
      // lookup — kept as a zero-cost marker so downstream deltas stay
      // comparable to prior benchmark runs.
      mark("countryLookup");

      const shouldRunRiskEngine = SystemFlagGuard.isRiskEngineEnabled();
      let finalRisk;

      if (shouldRunRiskEngine) {
        finalRisk = await RiskScoringService.calculateRiskScore(
          {
            context: "TRANSACTION",
            paymentIntentId,
            paymentActorId: paymentIntent.paymentActorId,
            amount: Number(paymentIntent.amount),
            currency: paymentIntent.currency,
            ipAddress,
            country,
            deviceFingerprint,
          },
          merchantUserId,
        );

        Logger.info("Phase 2 risk scoring completed", {
          paymentIntentId,
          riskScore: finalRisk.score,
          riskLevel: finalRisk.level,
          previousScore: paymentIntent.riskScore?.score,
          previousLevel: paymentIntent.riskScore?.level,
          isUpdate: !!paymentIntent.riskScore?.id,
        });

        AuditLogger.audit("phase2.risk.scoring.completed", {
          actor: "system",
          actorType: "SYSTEM",
          id: paymentIntentId,
          riskScore: finalRisk.score,
          riskLevel: finalRisk.level,
          previousScore: paymentIntent.riskScore?.score,
          previousLevel: paymentIntent.riskScore?.level,
          isUpdate: !!paymentIntent.riskScore?.id,
        });
      } else {
        Logger.warn("Risk engine disabled - skipping Phase 2 risk assessment", {
          paymentIntentId,
        });

        finalRisk = {
          score: 50,
          level: "MEDIUM" as RiskLevel,
          recommendation: "REVIEW" as const,
          signals: [],
          summary: { total_signals: 0, critical_signals: 0, high_signals: 0 },
          rulesTriggered: ["RISK_ENGINE_DISABLED"],
        };
      }
      mark("riskScoring");

      if (paymentIntent.status === PaymentIntentStatus.CANCELLED)
        throw new Error("Payment intent was cancelled");

      if (paymentIntent.expiresAt && paymentIntent.expiresAt < new Date()) {
        await this.shardRouter.executeScoped(merchantUserId, async (db) =>
          db.paymentIntent.update({
            where: { id: paymentIntentId },
            data: { status: PaymentIntentStatus.EXPIRED },
          }),
        );
        throw new Error("Payment intent has expired");
      }

      const amount = Number(paymentIntent.amount);
      const currency = paymentIntent.currency;
      const environment = paymentIntent.environment;
      const merchantId = paymentIntent.merchantId;
      const merchant = paymentIntent.merchant;
      const paymentActorId = paymentIntent.paymentActorId;
      const riskScore = finalRisk.score ?? 0;
      const riskLevel = finalRisk.level;

      const fee =
        amount * PaymentService.FEE_PERCENTAGE + PaymentService.FEE_FIXED;
      const netAmount = amount - fee;

      const [merchantMode, railType] = [
        EnvironmentResolver.resolve(merchant),
        PaymentRouter.route(merchant),
      ];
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

      if (railType === "LIMITED_REAL_RAILS" && environment === "LIVE") {
        const limits = await this.cacheService.getLimitedModeLimits();
        await LimitedModeGuard.enforce(
          this.shardRouter,
          merchantUserId,
          merchantId,
          amount,
          limits,
        );
      }

      if (environment === "LIVE" && simulation) {
        SecurityLogger.suspiciousActivity("LIVE simulation attempt blocked", {
          paymentIntentId: paymentIntentId,
        });

        throw new Error("Simulation not allowed in LIVE environment");
      }

      let gateway: any;
      if (environment === "TEST" && simulation) {
        gateway = await PaymentService.simulatePaymentGateway(
          amount,
          paymentMethod,
          {
            forceOutcome: simulation.outcome,
            forceFailureCode: simulation.failureCode,
          },
          riskScore,
        );
      } else if (environment === "TEST") {
        gateway = await PaymentService.simulatePaymentGateway(
          amount,
          paymentMethod,
          undefined,
          riskScore,
        );
      } else {
        // REAL rails for LIVE environment
        gateway = {
          success: true, // Placeholder
        };
      }
      mark("gatewayCall");

      if (!gateway) throw new Error("Payment gateway was not executed");

      const transactionId = crypto.randomUUID();
      const gatewaySucceeded = !!gateway?.success;
      const blocked = finalRisk.level === RiskLevel.BLOCKED;
      const finalStatus = blocked
        ? PaymentIntentStatus.FAILED
        : gatewaySucceeded
          ? PaymentIntentStatus.SUCCEEDED
          : PaymentIntentStatus.FAILED;
      const now = new Date();

      // Check blocked BEFORE opening the DB transaction — no point starting
      // a transaction just to immediately throw inside it. Still needs the
      // same conditional guard (only transition from a processable state).
      if (blocked) {
        SecurityLogger.suspiciousActivity(
          "Payment blocked by Phase 2 risk scoring",
          {
            paymentIntentId,
            riskScore: finalRisk.score,
            riskLevel: finalRisk.level,
            recommendation: finalRisk.recommendation,
            customerIp: ipAddress,
          },
        );
        await this.shardRouter.executeScoped(merchantUserId, async (db) => {
          await db.paymentIntent.updateMany({
            where: {
              id: paymentIntentId,
              status: {
                in: [
                  PaymentIntentStatus.REQUIRES_CONFIRMATION,
                  PaymentIntentStatus.PROCESSING,
                ],
              },
            },
            data: { status: PaymentIntentStatus.FAILED, paymentMethod },
          });
        });
        throw new Error("Payment blocked due to high risk");
      }

      const result = await this.shardRouter.executeScoped(
        merchantUserId,
        async (db) =>
          db.$transaction(
            async (tx) => {
              const tUpdate0 = performance.now();
              const introUpdate = await tx.paymentIntent.updateMany({
                where: {
                  id: paymentIntentId,
                  status: {
                    in: [
                      PaymentIntentStatus.REQUIRES_CONFIRMATION,
                      PaymentIntentStatus.PROCESSING,
                    ],
                  },
                },
                data: {
                  status: finalStatus,
                  paymentMethod,
                  capturedAt: gatewaySucceeded ? now : null,
                },
              });
              Logger.info("tx.updateMany", {
                ms: performance.now() - tUpdate0,
              });

              if (introUpdate.count === 0) {
                throw new Error("Payment intent not in a processable state");
              }

              const tCreate0 = performance.now();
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
                  status: finalStatus,
                  paymentMethod,
                  cardLast4:
                    paymentMethod === PaymentMethod.CARD ? cardLast4 : null,
                  cardBrand:
                    paymentMethod === PaymentMethod.CARD ? cardBrand : null,
                  cardToken:
                    paymentMethod === PaymentMethod.CARD ? cardToken : null,
                  senderBankName:
                    paymentMethod === PaymentMethod.BANK_TRANSFER
                      ? senderBankName
                      : null,
                  senderAccountMasked:
                    paymentMethod === PaymentMethod.BANK_TRANSFER
                      ? senderAccountLast4
                      : null,
                  failureReason: gatewaySucceeded
                    ? null
                    : gateway.failureReason,
                  failureCode: gatewaySucceeded ? null : gateway.failureCode,
                  ipAddress,
                  userAgent,
                  riskScore,
                  riskLevel,
                  metadata: {
                    riskSignals: finalRisk.signals,
                    riskSummary: finalRisk.summary,
                    riskRecommendation: finalRisk.recommendation,
                    scoringPhase: "phase2",
                    rulesTriggered: finalRisk.rulesTriggered,
                  } as unknown as Prisma.InputJsonValue,
                  createdAt: now,
                  processedAt: now,
                },
              });
              Logger.info("tx.transaction.create", {
                ms: performance.now() - tCreate0,
              });

              if (gatewaySucceeded) {
                const balanceField = this.getBalanceField(environment);

                const tMerchant0 = performance.now();
                const updatedMerchant = await tx.merchant.update({
                  where: { id: merchantId },
                  data: {
                    [balanceField]: { increment: netAmount },
                    updatedAt: now,
                  },
                  select: { [balanceField]: true },
                });
                Logger.info("tx.merchant.update", {
                  ms: performance.now() - tMerchant0,
                });

                const balanceAfter = Number(updatedMerchant[balanceField]);
                const balanceBefore = balanceAfter - netAmount;

                const tLog0 = performance.now();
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
                Logger.info("tx.balanceLog.create", {
                  ms: performance.now() - tLog0,
                });
              }

              return {
                transactionId,
                status: finalStatus as "SUCCEEDED" | "FAILED",
                environment,
                amount,
                fee,
                netAmount,
              };
            },
            { maxWait: 10000, timeout: 15000 },
          ),
      );
      mark("dbTransaction");

      if (paymentActorId) {
        this.actorService
          .updateActorMetrics(
            merchantUserId,
            paymentActorId,
            amount,
            riskScore,
            gateway.success,
          )
          .catch((err) =>
            Logger.error("Failed to update actor metrics", {
              error: err.message,
              paymentActorId,
            }),
          );
      }

      AuditLogger.audit("payment.processed.success", {
        actor: "system",
        actorType: "SYSTEM",
        transactionId: result.transactionId,
        status: result.status,
        environment: result.environment,
        amount: result.amount,
      });

      PaymentLogger.paymentCompleted(
        paymentIntentId,
        result.transactionId,
        result.amount,
      );

      this.publishPaymentEventAsync(
        gateway,
        result,
        paymentIntentId,
        merchantId,
        paymentMethod,
        paymentIntent.merchantCustomerRef,
        currency,
        now,
      ).catch((err) =>
        Logger.error("Payment event publish dispatch failed", {
          error: err.message,
        }),
      );
      mark("backgroundDispatched");

      Logger.info("processPayment perf", {
        paymentIntentId,
        totalMs: Math.round(marks["backgroundDispatched"] * 100) / 100,
        deltasMs: {
          flagCheck: Math.round(marks["flagCheck"] * 100) / 100,
          lockAcquire:
            Math.round((marks["lockAcquire"] - marks["flagCheck"]) * 100) / 100,
          countryAndLocatorLookup:
            Math.round(
              (marks["countryAndLocatorLookup"] - marks["lockAcquire"]) * 100,
            ) / 100,
          globalLookup:
            Math.round(
              (marks["globalLookup"] - marks["countryAndLocatorLookup"]) * 100,
            ) / 100,
          countryLookup:
            Math.round((marks["countryLookup"] - marks["globalLookup"]) * 100) /
            100,
          riskScoring:
            Math.round((marks["riskScoring"] - marks["countryLookup"]) * 100) /
            100,
          gatewayCall:
            Math.round((marks["gatewayCall"] - marks["riskScoring"]) * 100) /
            100,
          dbTransaction:
            Math.round((marks["dbTransaction"] - marks["gatewayCall"]) * 100) /
            100,
          backgroundDispatched:
            Math.round(
              (marks["backgroundDispatched"] - marks["dbTransaction"]) * 100,
            ) / 100,
        },
      });

      const isLive = result.environment === "LIVE";

      const safeResult = {
        ...result,
        failureReason:
          result.status === "FAILED"
            ? isLive
              ? "Payment could not be completed"
              : gateway.failureReason
            : null,
        failureCode:
          result.status === "FAILED"
            ? isLive
              ? PaymentFailureCode.GATEWAY_ERROR
              : gateway.failureCode
            : null,
      };
      return safeResult;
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

  private async publishPaymentEventAsync(
    gateway: any,
    result: {
      transactionId: string;
      status: "SUCCEEDED" | "FAILED";
      environment: Environment;
      amount: number;
    },
    paymentIntentId: string,
    merchantId: string,
    paymentMethod: PaymentMethod,
    merchantCustomerRef: string | null,
    currency: Currency,
    now: Date,
  ) {
    const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
    if (!shouldPublishEvents || !this.kafka) {
      if (shouldPublishEvents) {
        Logger.warn(
          "Webhooks enabled but Kafka producer unavailable — skipping publish",
        );
      }
      return;
    }

    try {
      if (gateway.success) {
        await this.kafka.publishPaymentSucceeded(
          result.transactionId,
          paymentIntentId,
          merchantId,
          {
            amount: result.amount,
            currency,
            paymentMethod,
            merchantCustomerRef,
            environment: result.environment,
            processedAt: now,
          },
        );
        Logger.info("Payment succeeded event published", {
          transactionId: result.transactionId,
        });
      } else {
        await this.kafka.publishPaymentFailed(
          paymentIntentId,
          merchantId,
          gateway.failureReason || "Payment failed",
          {
            transactionId: result.transactionId,
            amount: result.amount,
            currency,
            failureCode: gateway.failureCode,
            environment: result.environment,
          },
        );
        Logger.info("Payment failed event published", {
          paymentIntentId,
          transactionId: result.transactionId,
        });
      }
    } catch (kafkaError: any) {
      Logger.error("Failed to publish payment event", {
        error: kafkaError.message,
        transactionId: result.transactionId,
      });
    }
  }

  // private async publishPaymentEventAsync(
  //   gateway: any,
  //   result: {
  //     transactionId: string;
  //     status: "SUCCEEDED" | "FAILED";
  //     environment: Environment;
  //     amount: number;
  //   },
  //   paymentIntentId: string,
  //   merchantId: string,
  //   paymentMethod: PaymentMethod,
  //   merchantCustomerRef: string | null,
  //   currency: Currency,
  //   now: Date,
  // ) {
  //   const shouldPublishEvents = SystemFlagGuard.isWebhooksEnabled();
  //   if (!shouldPublishEvents || !this.kafka) {
  //     if (shouldPublishEvents) {
  //       Logger.warn(
  //         "Webhooks enabled but Kafka producer unavailable — skipping publish",
  //       );
  //     }
  //     return;
  //   }

  //   try {
  //     if (gateway.success) {
  //       await this.kafka.publishPaymentSucceeded(
  //         result.transactionId,
  //         paymentIntentId,
  //         merchantId,
  //         {
  //           amount: result.amount,
  //           currency,
  //           paymentMethod,
  //           merchantCustomerRef,
  //           environment: result.environment,
  //           processedAt: now,
  //         },
  //       );
  //       Logger.info("Payment succeeded event published", {
  //         transactionId: result.transactionId,
  //       });
  //     } else {
  //       await this.kafka.publishPaymentFailed(
  //         paymentIntentId,
  //         merchantId,
  //         gateway.failureReason || "Payment failed",
  //         {
  //           transactionId: result.transactionId,
  //           amount: result.amount,
  //           currency,
  //           failureCode: gateway.failureCode,
  //           environment: result.environment,
  //         },
  //       );
  //       Logger.info("Payment failed event published", {
  //         paymentIntentId,
  //         transactionId: result.transactionId,
  //       });
  //     }
  //   } catch (kafkaError: any) {
  //     Logger.error("Failed to publish payment event", {
  //       error: kafkaError.message,
  //       transactionId: result.transactionId,
  //     });
  //   }
  // }

  async getPublicPaymentIntent(
    id: string,
    pathEnvironment: "test" | "live",
  ): Promise<PublicPaymentIntentDTO | null> {
    const intent = await this.shardRouter.executeGlobal(async (db) => {
      return db.paymentIntent.findFirst({
        where: { id },
        select: {
          id: true,
          amount: true,
          currency: true,
          status: true,
          description: true,
          expiresAt: true,
          environment: true,
          merchant: { select: { businessName: true } },
          riskScore: true,
        },
      });
    });

    if (!intent) return null;

    const intentEnv = intent.environment === "LIVE" ? "live" : "test";
    if (intentEnv !== pathEnvironment) {
      throw new Error("Environment mismatch");
    }

    return {
      id: intent.id,
      amount: Number(intent.amount),
      currency: intent.currency,
      status: intent.status,
      description: intent.description,
      expiresAt: intent.expiresAt,
      merchant: intent.merchant,
      riskAnalysis: {
        score: intent.riskScore?.score,
        level: intent.riskScore?.level,
      },
    };
  }

  // ==================== HELPERS ====================
  protected static async simulatePaymentGateway(
    amount: number,
    method: PaymentMethod,
    options?: {
      forceOutcome?: "success" | "fail";
      forceFailureCode?: PaymentFailureCode;
    },
    riskScore?: number,
  ): Promise<{
    success: boolean;
    failureReason?: string;
    failureCode?: PaymentFailureCode;
  }> {
    // await new Promise((r) => setTimeout(r, 500 + Math.random() * 700));
    const latency = Number(process.env.SIMULATED_GATEWAY_LATENCY_MS ?? "0");

    if (latency > 0) {
      await new Promise((resolve) => setTimeout(resolve, latency));
    }

    if (options?.forceOutcome === "success") {
      return { success: true };
    }

    if (options?.forceOutcome === "fail") {
      return {
        success: false,
        failureCode:
          options.forceFailureCode ?? PaymentFailureCode.GATEWAY_ERROR,
        failureReason: "Simulated failure",
      };
    }

    let failureRate = 0.05;
    if (riskScore) {
      if (riskScore > 80) failureRate = 0.3;
      else if (riskScore > 60) failureRate = 0.15;
      else if (riskScore > 40) failureRate = 0.1;
    }

    if (Math.random() < failureRate) {
      const failures = [
        PaymentFailureCode.INSUFFICIENT_FUNDS,
        PaymentFailureCode.CARD_DECLINED,
        PaymentFailureCode.INVALID_CARD,
        PaymentFailureCode.EXPIRED_CARD,
        PaymentFailureCode.NETWORK_ERROR,
        PaymentFailureCode.FRAUD_SUSPECTED,
        PaymentFailureCode.RISK_BLOCKED,
        PaymentFailureCode.GATEWAY_ERROR,
      ];

      const failureCode = failures[Math.floor(Math.random() * failures.length)];

      return {
        success: false,
        failureCode,
        failureReason: "Simulated gateway failure",
      };
    }

    return { success: true };
  }

  private isPrivateOrLoopback(ip: string): boolean {
    return (
      ip === "127.0.0.1" ||
      ip === "::1" ||
      ip.startsWith("::ffff:127.") ||
      ip.startsWith("10.") ||
      ip.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
    );
  }

  private async getCachedCountryFromIP(
    ip?: string,
  ): Promise<SupportedCountry | undefined> {
    if (!ip || this.isPrivateOrLoopback(ip)) return undefined;

    const cacheKey = `ip:country:${ip}`;
    const cached = await this.redis.getCache<string>(cacheKey);
    if (cached !== null && cached !== undefined) {
      return cached === "__none__" ? undefined : (cached as SupportedCountry);
    }

    const country = await PaymentService.getCountryFromIP(ip);
    // cache positive results long (rarely changes), negative results short
    // (retry sooner in case it was a transient ipinfo.io failure)
    await this.redis.cache(
      cacheKey,
      country ?? "__none__",
      country ? 86400 : 300,
    );

    return country;
  }

  protected static async getCountryFromIP(
    ip?: string,
  ): Promise<SupportedCountry | undefined> {
    if (!ip) return undefined;
    const token = process.env.IPINFO_TOKEN;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);

    try {
      const res = await fetch(
        `https://ipinfo.io/${ip}/json${token ? `?token=${token}` : ""}`,
        { signal: controller.signal },
      );
      const info = await res.json();
      const countryCode = info.country?.toUpperCase();
      if (!countryCode) return undefined;
      if (
        Object.values(SupportedCountry).includes(
          countryCode as SupportedCountry,
        )
      ) {
        return countryCode as SupportedCountry;
      }
      return undefined;
    } catch (err) {
      Logger.warn("getCountryFromIP failed or timed out", {
        ip,
        error: (err as Error).message,
      });
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }
}
