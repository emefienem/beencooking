// backend/services/payment/src/service/payment.service.ts
import crypto from "crypto";
import {
  Currency,
  DisputeStatus,
  Environment,
  PaymentIntentStatus,
  PaymentMethod,
  Prisma,
  RiskLevel,
  TransactionStatus,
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
import { WebhookService } from "../../../webhook/src/service/webhook.service";
import { velocityCheckService } from "../../../merchant/src/service/velocity-check";
import ipinfo from "ipinfo";
import { CacheService } from "../cache/cache.service";
import { PaymentActorService } from "./payment.actor.service";
import {
  CreateDisputeInput,
  CreatePaymentIntentInput,
  PaymentFailureCode,
  PublicPaymentIntentDTO,
  RefundPaymentInput,
} from "../types/payment.types";
import { buildMerchantContext } from "@shared/domain/merchant/merchant.context.factory";
import { PaymentRouter } from "@shared/domain/payments/payment.router";
import { EnvironmentResolver } from "@shared/domain/environment/environment.resolver";
import { MerchantMode } from "@shared/domain/environment/merchant.mode";
import { LimitedModeGuard } from "@shared/domain/environment/limited.mode.guard";
import { BalanceHelper } from "../utils/balanceHelper";
import { SupportedCountry } from "@shared/domain/country/country.config";
import { inferDeviceType } from "@shared/utils/helper";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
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
    RiskScoringService.initialize(shardRouter, redis);
    WebhookService.initialize(shardRouter, redis);
    SystemFlagGuard.initialize(redis);
  }

  /**
   * Helper: Find merchant's userId by searching all the shards
   */
  private async findMerchantUserId(merchantId: string): Promise<string> {
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      });

      if (!merchant) return null;

      return merchant.userId;
    });

    if (!result) {
      throw new Error(`Merchant not found: ${merchantId}`);
    }

    Logger.info("Found merchant userId", {
      merchantId,
      userId: result,
    });

    return result;
  }

  private getMerchantCurrency(
    merchant: {
      liveCurrency: string;
      testCurrency: string;
    },
    environment: Environment
  ): string {
    return environment === "LIVE"
      ? merchant.liveCurrency
      : merchant.testCurrency;
  }

  /** get balance for specific environment */
  private getBalanceField(
    environment: Environment
  ): "liveBalance" | "testBalance" {
    return environment === "LIVE" ? "liveBalance" : "testBalance";
  }

  private async linkDeviceToActor(
    paymentActorId: string,
    fingerprint: string,
    shardingKey: string,
    userAgent?: string
  ): Promise<void> {
    await this.shardRouter.executeScoped(shardingKey, async (db) => {
      // First, find or create the global device
      let device = await db.actorDevice.findUnique({
        where: { fingerprint },
      });

      if (!device) {
        device = await db.actorDevice.create({
          data: {
            fingerprint,
            deviceType: inferDeviceType(userAgent),
            firstSeenAt: new Date(),
            lastSeenAt: new Date(),
          },
        });
      } else {
        await db.actorDevice.update({
          where: { fingerprint },
          data: { lastSeenAt: new Date() },
        });
      }

      // Link device to actor
      const existingLink = await db.paymentActorDevice.findFirst({
        where: {
          paymentActorId,
          actorDeviceId: device.id,
        },
      });

      if (!existingLink) {
        await db.paymentActorDevice.create({
          data: {
            paymentActorId,
            actorDeviceId: device.id,
            confidence: 0.5, // Initial confidence
            linkedAt: new Date(),
          },
        });
      } else {
        // Increase confidence each time we see this device-actor pair
        await db.paymentActorDevice.update({
          where: { id: existingLink.id },
          data: {
            confidence: Math.min(existingLink.confidence + 0.1, 1.0),
          },
        });
      }
    });
  }

  // ================= CREATE PAYMENT INTENT =================
  async createPaymentIntent(
    input: CreatePaymentIntentInput,
    environment: Environment
  ) {
    const {
      merchantId,
      amount,
      // currency = "USD",
      description,
      ipAddress,
      deviceFingerprint,
      userAgent,
      bankAccountNumber,
      senderName,
      merchantCustomerRef,
      metadata,
    } = input;

    await SystemFlagGuard.checkFlags(["maintenance", "payments"]);
    const lockKey = `intent:create:${merchantId}:${environment}`;
    const lockValue = await this.redis.acquireLock(lockKey, 30); // 30 seconds lock

    if (!lockValue) {
      throw new Error("Intent creation is locked");
    }

    try {
      const merchantUserId = await this.findMerchantUserId(merchantId);

      const customerCountry = await PaymentService.getCountryFromIP(ipAddress);

      // if (!customerCountry)
      //   throw new Error("Unable to determine customer country");

      // if (!CountryService.isCountryActive(customerCountry!)) {
      //   throw new Error(
      //     `Payments from ${customerCountry} are not supported yet`
      //   );
      // }

      // find or create PaymentActor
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
          merchantUserId
        );

      // LINK DEVICE TO ACTOR
      if (deviceFingerprint) {
        await this.linkDeviceToActor(
          paymentActorId,
          deviceFingerprint,
          merchantUserId,
          userAgent
        );
      }

      // verify merchant and create payment intent
      const paymentIntent = await this.shardRouter.executeScoped(
        merchantUserId,
        async (db) => {
          const merchant = await db.merchant.findUnique({
            where: { id: merchantId },
          });

          if (!merchant) throw new Error(`Merchant not found: ${merchantId}`);
          const merchantMode = EnvironmentResolver.resolve(merchant);
          if (merchantMode === MerchantMode.SUSPENDED) {
            throw new Error("This account is suspended");
          }

          if (environment === "LIVE") {
            // live environment requires KYC approval
            if (!merchant.isVerified) {
              throw new Error("Live payments require KYC approval");
            }
            if (merchantMode === MerchantMode.TEST) {
              throw new Error(
                "This account is in test mode. Complete KYC to process live payments"
              );
            }
            // if (merchantMode === MerchantMode.SUSPENDED) {
            //   throw new Error("Merchant account is suspended");
            // }
          }

          const currency = this.getMerchantCurrency(
            merchant,
            environment
          ) as Currency;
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

          if (!velocityCheck.allowed)
            throw new Error(velocityCheck.reason || "Velocity limit exceeded");

          const expiresAt = new Date(
            Date.now() + PaymentService.INTENT_EXPIRY_MINUTES * 60000
          );

          // const currency =
          //   environment === "LIVE"
          //     ? merchant.liveCurrency
          //     : merchant.testCurrency;
          // const currency = this.getMerchantCurrency(merchant, environment);

          // create payment intent
          const intent = db.paymentIntent.create({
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
            // action: "create",
          });

          return intent;
        }
      );
      const shouldRunRiskEngine = await SystemFlagGuard.isRiskEngineEnabled();

      // calculate risk score
      // const riskResult = await RiskScoringService.calculateRiskScore(
      //   {
      //     context: "INTENT",
      //     paymentIntentId: paymentIntent.id,
      //     paymentActorId,
      //     amount,
      //     currency: paymentIntent.currency,
      //     ipAddress,
      //     country: customerCountry,
      //     deviceFingerprint,
      //   },
      //   merchantUserId
      // );

      // Logger.info("Risk scoring completed", {
      //   paymentIntentId: paymentIntent.id,
      //   paymentActorId,
      //   riskScore: riskResult.score,
      //   riskLevel: riskResult.level,
      //   isNewActor,
      // });

      // AuditLogger.audit("phase1.risk.scoring.completed", {
      //   actor: "system",
      //   actorType: "SYSTEM",
      //   paymentIntentId: paymentIntent.id,
      //   paymentActorId,
      //   riskScore: riskResult.score,
      //   riskLevel: riskResult.level,
      //   isNewActor,
      //   environment: paymentIntent.environment,
      // });

      // PaymentLogger.intentCreated(merchantId, paymentIntent.id, amount);
      let riskResult;
      if (shouldRunRiskEngine) {
        riskResult = await RiskScoringService.calculateRiskScore(
          {
            context: "INTENT",
            paymentIntentId: paymentIntent.id,
            paymentActorId,
            amount,
            currency: paymentIntent.currency,
            ipAddress,
            country: customerCountry,
            deviceFingerprint,
          },
          merchantUserId
        );

        Logger.info("Risk scoring completed", {
          paymentIntentId: paymentIntent.id,
          paymentActorId: paymentActorId,
          riskScore: riskResult.score,
          riskLevel: riskResult.level,
          isNewActor,
        });

        AuditLogger.audit("phase1.risk.scoring.completed", {
          actor: "system",
          actorType: "SYSTEM",
          paymentIntentId: paymentIntent.id,
          paymentActorId,
          riskScore: riskResult.score,
          riskLevel: riskResult.level,
          isNewActor,
          environment: paymentIntent.environment,
        });
      } else {
        // default risk assessment when engine is disabled
        Logger.warn("Risk engine disabled - using default risk level", {
          paymentIntentId: paymentIntent.id,
        });
        riskResult = {
          score: 50,
          level: "MEDIUM" as RiskLevel,
          recommendation: "REVIEW" as const,
          signals: [],
          summary: { total_signals: 0, critical_signals: 0, high_signals: 0 },
          rulesTriggered: ["RISK_ENGINE_DISABLED"],
        };
      }

      PaymentLogger.intentCreated(merchantId, paymentIntent.id, amount);

      // Send webhook (with graceful degradation)
      const shouldSendWebhook = await SystemFlagGuard.isWebhooksEnabled();

      // send webhook
      // try {
      //   await WebhookService.sendWebhook(
      //     {
      //       event: WebhookService.EVENTS.PAYMENT_INTENT_CREATED,
      //       merchantId,
      //       data: {
      //         id: paymentIntent.id,
      //         amount,
      //         currency: paymentIntent.currency,
      //         environment,
      //         riskScore: riskResult.score,
      //         riskLevel: riskResult.level,
      //         merchantCustomerRef,
      //       },
      //     },
      //     environment
      //   );
      // } catch (webhookError: any) {
      //   Logger.error("Webhook failed", { error: webhookError.message });
      // }
      if (shouldSendWebhook) {
        try {
          await WebhookService.sendWebhook(
            {
              event: WebhookService.EVENTS.PAYMENT_INTENT_CREATED,
              merchantId,
              data: {
                id: paymentIntent.id,
                amount,
                currency: paymentIntent.currency,
                environment,
                riskScore: riskResult.score,
                riskLevel: riskResult.level,
                merchantCustomerRef,
              },
            },
            environment
          );
        } catch (webhookError: any) {
          Logger.error("Webhook failed", { error: webhookError.message });
        }
      } else {
        Logger.info("Webhook skipped - webhooks disabled", {
          paymentIntentId: paymentIntent.id,
        });
      }

      // return paymentIntent;
      return {
        id: paymentIntent.id,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        status: paymentIntent.status,
        environment: paymentIntent.environment,
        riskAnalysis: {
          score: riskResult.score,
          level: riskResult.level,
          recommendation: riskResult.recommendation,
          signals: riskResult.signals.slice(0, 5), // Top 5 signals
        },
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
    // ENFORCE SYSTEM FLAGS
    await SystemFlagGuard.checkFlags(["maintenance", "payments"]);
    const lockKey = `intent:confirm:${paymentIntentId}`;
    const lock = await this.redis.acquireLock(lockKey, 30); // 30 sec lock
    if (!lock) throw new Error("Intent already locked");

    try {
      // global lookup
      const intent = await this.shardRouter.executeGlobal(async (db) => {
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

        if (!candidate) return null;

        return {
          id: candidate.id,
          status: candidate.status,
          expiresAt: candidate.expiresAt,
          environment: candidate.environment,
          merchantId: candidate.merchantId,
          merchantUserId: candidate.merchant.userId,
        };
      });

      if (!intent) throw new Error("Payment intent not found");
      const intentEnv = intent.environment === "LIVE" ? "live" : "test";

      if (intentEnv !== pathEnvironment) {
        throw new Error(
          `Environment mismatch: intent is ${
            intent.environment
          }, request is ${pathEnvironment.toUpperCase()}`
        );
      }
      if (intent.expiresAt < new Date()) {
        await this.shardRouter.executeScoped(
          intent.merchantUserId,
          async (db) => {
            await db.paymentIntent.update({
              where: { id: paymentIntentId },
              data: {
                status: PaymentIntentStatus.EXPIRED,
                expiresAt: new Date(),
              },
            });
          }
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
      if (intent.status !== PaymentIntentStatus.REQUIRES_CONFIRMATION)
        throw new Error(
          `Payment intent already ${intent.status.toLowerCase()}`
        );

      // update using merchantUserId as shard key
      const updated = await this.shardRouter.executeScoped(
        intent.merchantUserId,
        async (db) => {
          const result = db.paymentIntent.update({
            where: {
              id: paymentIntentId,
              status: PaymentIntentStatus.REQUIRES_CONFIRMATION, //ß
            },
            data: {
              status: PaymentIntentStatus.PROCESSING,
              confirmedAt: new Date(),
              processingStartedAt: new Date(),
            },
            select: {
              id: true,
              status: true,
              confirmedAt: true,
              environment: true,
            }, // avoid FK errors
          });
          AuditLogger.audit("payment.intent.confirmed", {
            actor: "system",
            actorType: "SYSTEM",
            paymentIntentId,
            merchantId: intent.merchantId,
            oldStatus: intent.status,
            environment: intent.environment,
          });
          return result;
        }
      );

      return updated;
    } finally {
      await this.redis.releaseLock(lockKey, lock);
    }
  }

  async cancelPaymentIntent(
    paymentIntentId: string,
    pathEnvironment: "test" | "live"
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
          `Cannot cancel payment intent in status ${intent.status}`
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
        }
      );
      AuditLogger.audit("payment.intent.cancelled", {
        actor: "customer", // Or get from request context
        actorType: "CUSTOMER",
        paymentIntentId,
        merchantId: intent.merchantId,
        status: intent.status,
      });
      // webhook
      await WebhookService.sendWebhook(
        {
          event: WebhookService.EVENTS.PAYMENT_CANCELLED,
          merchantId: intent.merchantId,
          data: { id: paymentIntentId },
        },
        intent.environment
      );

      return { status: PaymentIntentStatus.CANCELLED };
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
      simulation?: {
        outcome?: "success" | "fail";
        failureCode?: PaymentFailureCode;
      };
      deviceFingerprint?: string;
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
      simulation,
      deviceFingerprint,
    } = input;
    // ENFORCE SYSTEM FLAGS
    await SystemFlagGuard.checkFlags(["maintenance", "payments"]);

    const lockKey = `payment:${paymentIntentId}`;
    const lock = await this.redis.acquireLock(lockKey, 60); // 60 seconds lock
    if (!lock) throw new Error("Payment already processing");

    try {
      const paymentIntent = await this.shardRouter.executeGlobal(async (db) => {
        const found = await db.paymentIntent.findUnique({
          where: { id: paymentIntentId },
          include: { paymentActor: true, merchant: true, riskScore: true },
        });

        if (!found) return null;

        return {
          ...found,
          merchantUserId: found.merchant.userId,
        };
      });

      if (!paymentIntent) throw new Error("Payment intent not found");
      if (!paymentIntent.paymentActorId)
        throw new Error("Payment actor not found");
      const merchantUserId = paymentIntent.merchantUserId;

      const intentEnv = paymentIntent.environment === "LIVE" ? "live" : "test";

      if (intentEnv !== pathEnvironment) {
        throw new Error(
          `Environment mismatch: intent is ${
            paymentIntent.environment
          }, request is ${pathEnvironment.toUpperCase()}`
        );
      }
      const country = await PaymentService.getCountryFromIP(ipAddress);

      // risk scoring with graceful degradation
      const shouldRunRiskEngine = await SystemFlagGuard.isRiskEngineEnabled();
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
          merchantUserId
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
        // Block high-risk payments
        // if (finalRisk.level === RiskLevel.BLOCKED) {
        //   await this.shardRouter.executeScoped(merchantUserId, async (db) => {
        //     await db.paymentIntent.update({
        //       where: { id: paymentIntentId },
        //       data: { status: PaymentIntentStatus.FAILED },
        //     });
        //   });

        //   SecurityLogger.suspiciousActivity(
        //     "Payment blocked by Phase 2 risk scoring",
        //     { paymentIntentId, riskScore: finalRisk.score }
        //   );

        //   throw new Error("Payment blocked due to high risk");
        // }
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

      // const finalRisk = await RiskScoringService.calculateRiskScore(
      //   {
      //     context: "TRANSACTION",
      //     paymentIntentId,
      //     paymentActorId: paymentIntent.paymentActorId,
      //     amount: Number(paymentIntent.amount),
      //     currency: paymentIntent.currency,
      //     ipAddress,
      //     country,
      //     deviceFingerprint,
      //   },
      //   merchantUserId
      // );

      // Logger.info("Phase 2 risk scoring completed", {
      //   paymentIntentId,
      //   riskScore: finalRisk.score,
      //   riskLevel: finalRisk.level,
      //   previousScore: paymentIntent.riskScore?.score,
      //   previousLevel: paymentIntent.riskScore?.level,
      //   isUpdate: !!paymentIntent.riskScore?.id,
      // });

      // AuditLogger.audit("phase2.risk.scoring.completed", {
      //   actor: "system",
      //   actorType: "SYSTEM",
      //   id: paymentIntentId,
      //   riskScore: finalRisk.score,
      //   riskLevel: finalRisk.level,
      //   previousScore: paymentIntent.riskScore?.score,
      //   previousLevel: paymentIntent.riskScore?.level,
      //   isUpdate: !!paymentIntent.riskScore?.id,
      // });

      if (paymentIntent.status === PaymentIntentStatus.CANCELLED)
        throw new Error("Payment intent was cancelled");

      // check if intent has expired
      if (paymentIntent.expiresAt && paymentIntent.expiresAt < new Date()) {
        await this.shardRouter.executeScoped(merchantUserId, async (db) =>
          db.paymentIntent.update({
            where: { id: paymentIntentId },
            data: { status: PaymentIntentStatus.EXPIRED },
          })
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
          riskScore
        );
      } else if (environment === "TEST") {
        gateway = await PaymentService.simulatePaymentGateway(
          amount,
          paymentMethod,
          undefined,
          riskScore
        );
      } else {
        // REAL rails for LIVE environment
        // gateway = await this.railsService.processPayment(...)
        // For now, simulate but mark as real
        //       gateway = await this.railsService.processPayment({
        //   amount,
        //   method: paymentMethod,
        // });
      }
      if (!gateway) throw new Error("Payment gateway was not executed");

      const transactionId = crypto.randomUUID();
      const status = gateway?.success ? "SUCCEEDED" : "FAILED";
      const now = new Date();

      // execute DB updates in atomic transaction with increased timeout
      const result = await this.shardRouter.executeScoped(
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
                  riskScore: true,
                },
              });

              if (!intent) throw new Error("Payment intent not found");

              if (
                intent.status === PaymentIntentStatus.SUCCEEDED ||
                intent.status === PaymentIntentStatus.FAILED
              ) {
                throw new Error(
                  `Payment already ${intent.status.toLowerCase()}`
                );
              }

              if (
                intent.status !== PaymentIntentStatus.REQUIRES_CONFIRMATION &&
                intent.status !== PaymentIntentStatus.PROCESSING
              ) {
                throw new Error(`Invalid state: ${intent.status}`);
              }

              if (finalRisk.level === RiskLevel.BLOCKED) {
                await tx.paymentIntent.update({
                  where: { id: paymentIntentId },
                  data: { status: PaymentIntentStatus.FAILED },
                });

                SecurityLogger.suspiciousActivity(
                  "Payment blocked by Phase 2 risk scoring",
                  {
                    paymentIntentId,
                    riskScore: finalRisk.score,
                    riskLevel: finalRisk.level,
                    recommendation: finalRisk.recommendation,
                    customerIp: ipAddress,
                  }
                );

                throw new Error("Payment blocked due to high risk");
              }
              //               if (finalRisk.level === RiskLevel.HIGH || finalRisk.score > 70) {
              //   Logger.warn("High-risk payment requires review", {
              //     paymentIntentId,
              //     riskScore: finalRisk.score,
              //     riskLevel: finalRisk.level,
              //     recommendation: finalRisk.recommendation,
              //   });
              //   // Here you could implement additional verification steps
              //   // like 3DS, phone verification, or manual review
              // }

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
                  // isSimulated,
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
                  failureReason: gateway.success ? null : gateway.failureReason,
                  failureCode: gateway.success ? null : gateway.failureCode,
                  ipAddress,
                  userAgent,
                  riskScore,
                  riskLevel,
                  metadata: {
                    riskSignals: finalRisk.signals,
                    riskSummary: finalRisk.summary,
                    riskRecommendation: finalRisk.recommendation,
                    scoringPhase: "phase2", // or 'phase1'
                    rulesTriggered: finalRisk.rulesTriggered,
                  } as unknown as Prisma.InputJsonValue,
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
              maxWait: 10000,
              timeout: 15000,
            }
          )
      );

      // a post-transaction operations (async, non-blocking)
      // update actor metrics (does not await, fire and forget)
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
        result.amount
      );

      // send webhooks (async, don't block)
      // if (gateway.success) {
      //   WebhookService.sendPaymentSucceeded(
      //     result.transactionId,
      //     result.environment
      //   ).catch((err) =>
      //     Logger.error("Webhook failed", { error: err.message })
      //   );
      // } else {
      //   WebhookService.sendPaymentFailed(
      //     result.transactionId,
      //     result.environment
      //   ).catch((err) =>
      //     Logger.error("Webhook failed", { error: err.message })
      //   );
      // }
      const shouldSendWebhook = await SystemFlagGuard.isWebhooksEnabled();

      if (shouldSendWebhook) {
        if (gateway.success) {
          WebhookService.sendPaymentSucceeded(
            result.transactionId,
            result.environment
          ).catch((err) =>
            Logger.error("Webhook failed", { error: err.message })
          );
        } else {
          WebhookService.sendPaymentFailed(
            result.transactionId,
            result.environment
          ).catch((err) =>
            Logger.error("Webhook failed", { error: err.message })
          );
        }
      } else {
        Logger.info("Webhooks disabled - skipping webhook delivery", {
          transactionId: result.transactionId,
        });
      }
      const isLive = result.environment === "LIVE";

      // return result;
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

  async recoverPaymentIntent(
    paymentIntentId: string,
    pathEnvironment: "test" | "live"
  ) {
    const intent = await this.shardRouter.executeGlobal((db) =>
      db.paymentIntent.findUnique({
        where: { id: paymentIntentId },
        include: { merchant: true, transaction: true },
      })
    );

    if (!intent) throw new Error("Payment intent not found");
    if (intent.transaction) return { status: intent.status }; // already resolved

    const intentEnv = intent.environment === "LIVE" ? "live" : "test";
    if (intentEnv !== pathEnvironment) throw new Error("Environment mismatch");

    if (intent.status !== PaymentIntentStatus.PROCESSING) {
      return { status: intent.status };
    }

    const expired =
      intent.processingStartedAt &&
      Date.now() - intent.processingStartedAt.getTime() > 2 * 60 * 1000;

    if (!expired) {
      return { status: PaymentIntentStatus.PROCESSING };
    }

    await this.shardRouter.executeScoped(intent.merchant.userId, async (db) => {
      await db.paymentIntent.update({
        where: { id: paymentIntentId },
        data: {
          status: PaymentIntentStatus.REQUIRES_CONFIRMATION,
          processingStartedAt: null,
        },
      });
    });

    return { status: PaymentIntentStatus.REQUIRES_CONFIRMATION };
  }

  async getPublicPaymentIntent(
    id: string,
    pathEnvironment: "test" | "live"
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

  // ==================== REFUNDS ====================
  async createRefund(
    input: RefundPaymentInput,
    pathEnvironment: "test" | "live"
  ) {
    const { transactionId, amount, reason, notes } = input;

    const lockKey = `refund:create:${transactionId}`;
    const lock = await this.redis.acquireLock(lockKey, 60); // 60 seconds lock
    if (!lock) throw new Error("Refund already in progress");

    try {
      // find transaction across shards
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
          }, transaction in ${pathEnvironment.toUpperCase()} environment`
        );

      const merchantUserId = transaction.merchant.userId;
      const balanceField = this.getBalanceField(transaction.environment);
      const refundAmount = amount || parseFloat(transaction.amount.toString());
      const balanceHelper = new BalanceHelper(this.shardRouter);

      // critical: create refund + adjust balance in transaction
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

      // non-critical: update refundedAmount and transaction status outside transaction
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
        actor: "merchant", // Get from request context in controller
        actorType: "MERCHANT",
        merchantId: transaction.merchantId,
        refundId: createdRefund.id,
        environment: transaction.environment,
      });

      // trigger webhook
      await WebhookService.sendRefundCreated(
        createdRefund.id,
        transaction.environment
      );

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
    pathEnvironment: "test" | "live"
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
      const transaction = await this.shardRouter.executeGlobal(async (db) => {
        return db.transaction.findUnique({
          where: { id: transactionId },
          include: { merchant: true, dispute: true },
        });
      });

      if (!transaction) throw new Error("Transaction not found");

      const txnEnv = transaction.environment === "LIVE" ? "live" : "test";
      if (txnEnv !== pathEnvironment)
        throw new Error(
          `Cannot dispute ${
            transaction.environment
          }, transaction in ${pathEnvironment.toUpperCase()} environment`
        );

      if (transaction.status !== TransactionStatus.SUCCEEDED)
        throw new Error("Can only dispute succeeded transactions");
      if (transaction.dispute && transaction.dispute.length > 0)
        throw new Error("Transaction already has an active dispute");

      const merchantUserId = transaction.merchant.userId;
      const environment = transaction.environment;
      const disputeAmount = amount || parseFloat(transaction.amount.toString());
      const balanceField = this.getBalanceField(environment);

      const balanceHelper = new BalanceHelper(this.shardRouter);

      // create dispute and hold funds atomically
      const dispute = await this.shardRouter.executeScoped(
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
                status: DisputeStatus.OPEN,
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

      AuditLogger.audit("disputed.created", {
        actor: "customer",
        actorType: "CUSTOMER",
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

  async resolveDispute(
    disputeId: string,
    outcome: "WON" | "LOST",
    pathEnvironment: "test" | "live"
  ) {
    const lockKey = `dispute:resolve:${disputeId}`;
    const lock = await this.redis.acquireLock(lockKey, 60); // 60 seconds lock
    if (!lock) throw new Error("Dispute resolution in progress");

    try {
      const dispute = await this.shardRouter.executeGlobal(async (db) => {
        return db.dispute.findUnique({
          where: { id: disputeId },
          include: { merchant: true, transaction: true },
        });
      });

      if (!dispute) throw new Error("Dispute not found");

      const disputeEnv = dispute.environment === "LIVE" ? "live" : "test";
      if (disputeEnv !== pathEnvironment)
        throw new Error(
          `Cannot dispute ${
            dispute.environment
          }, transaction in ${pathEnvironment.toUpperCase()} environment`
        );
      if (dispute.status !== DisputeStatus.OPEN)
        throw new Error("Dispute already resolved");

      const merchantUserId = dispute.merchant.userId;
      // const merchantId = dispute.merchant.id;
      const balanceField = this.getBalanceField(dispute.environment);
      const balanceHelper = new BalanceHelper(this.shardRouter);

      const resolvedDispute = await this.shardRouter.executeScoped(
        merchantUserId,
        async (db) => {
          return db.$transaction(async (tx) => {
            // update dispute status
            const updatedDispute = await tx.dispute.update({
              where: { id: disputeId },
              data: { status: outcome, resolvedAt: new Date() },
            });

            const txnId = dispute.transactionId;
            // adjust held funds depending on outcome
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
                data: { status: TransactionStatus.DISPUTED },
              });
            } else if (outcome === "WON") {
              // optionally, i can keep funds deducted for refund/penalty
              // implement the custom logic here
              await tx.transaction.update({
                where: { id: txnId },
                data: { status: TransactionStatus.SUCCEEDED }, // CHANGE LATER (probably to DISPUTED_WON) OR MAYBE NOT
              });
            }

            return updatedDispute;
          });
        }
      );

      AuditLogger.audit("dispute.resolved", {
        actor: "admin",
        actorType: "ADMIN",
        disputeId: resolvedDispute.id,
        outcome,
        environment: resolvedDispute.environment,
      });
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
    const env = pathEnvironment === "live" ? "LIVE" : "TEST";

    const disputes = await this.shardRouter.executeGlobal(async (db) => {
      return db.dispute.findMany({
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
    });

    return disputes;
  }

  // ==================== HELPERS ====================
  protected static async simulatePaymentGateway(
    amount: number,
    method: PaymentMethod,
    options?: {
      forceOutcome?: "success" | "fail";
      forceFailureCode?: PaymentFailureCode;
    },
    riskScore?: number
  ): Promise<{
    success: boolean;
    failureReason?: string;
    failureCode?: PaymentFailureCode;
  }> {
    await new Promise((r) => setTimeout(r, 500 + Math.random() * 700));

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

  // protected static async getCountryFromIP(
  //   ip?: string
  // ): Promise<string | undefined> {
  //   if (!ip) return undefined;
  //   try {
  //     const token = process.env.IPINFO_TOKEN;
  //     const info = await ipinfo(ip, token ? { token } : undefined);
  //     return info.country;
  //   } catch {
  //     return undefined;
  //   }
  // }

  protected static async getCountryFromIP(
    ip?: string
  ): Promise<SupportedCountry | undefined> {
    if (!ip) return undefined;

    try {
      const token = process.env.IPINFO_TOKEN;
      const info = await ipinfo(ip, token ? { token } : undefined);

      const countryCode = info.country?.toUpperCase();

      if (!countryCode) return undefined;

      //untime validation against enum
      if (
        Object.values(SupportedCountry).includes(
          countryCode as SupportedCountry
        )
      ) {
        return countryCode as SupportedCountry;
      }

      return undefined;
    } catch {
      return undefined;
    }
  }
}
