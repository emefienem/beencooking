// backend/services/payment/src/controller/payment.ts
import { Router, Request, Response } from "express";
import { PaymentService } from "../service/payment.service";
import { KafkaProducer } from "../kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { Logger, PaymentLogger, SecurityLogger } from "@shared/logger/logger";
import { getDeviceFingerprintFromHeaders } from "@shared/utils/helper";
import { ShardRouter } from "@shared/database/shard-router";
import { authenticate } from "../http/middleware";
import { environmentRouteMiddleware } from "@shared/middleware/environment.middleware";
import { Environment } from "@shared/generated/prisma";
import { IdempotencyMiddleware } from "../middleware/idempotency.middleware";
import { RefundService } from "../service/refund.service";
import { DisputeService } from "@shared/domain/payments/dispute.service";
import { StripeService } from "@shared/domain/payments/stripe.service";
import { SubscriptionPlanService } from "../service/subscription-plan.service";
import { CustomerSubscriptionService } from "../service/customer-subscription.service";
import {
  InsufficientBalanceError,
  PayoutOnboardingIncompleteError,
  PayoutService,
} from "../service/payout.service";
import { StripeConnectService } from "@shared/domain/payments/stripe-connect.service";

export class PaymentController {
  public router: Router;
  private idempotency: IdempotencyMiddleware;

  constructor(
    private kafkaProducer: KafkaProducer,
    private redisClient: RedisClient,
    private shardRouter: ShardRouter,
    private paymentService: PaymentService,
    private refundService: RefundService,
    private disputeService: DisputeService,
    private subscriptionPlanService: SubscriptionPlanService,
    private customerSubscriptionService: CustomerSubscriptionService,
    private stripeService: StripeService,
    private payoutService: PayoutService,
    private stripeConnectService: StripeConnectService,
  ) {
    this.router = Router();

    this.idempotency = new IdempotencyMiddleware(shardRouter, redisClient);

    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    for (const env of ["test", "live"] as const) {
      const route = `/v1/${env}`;
      // Payments
      this.router.post(
        `${route}/create-intent`,
        environmentRouteMiddleware,
        authenticate,
        this.createPaymentIntent.bind(this),
      );

      this.router.get(
        `${route}/intents/:id`,
        environmentRouteMiddleware,
        this.getPayment.bind(this),
      );

      this.router.post(
        `${route}/confirm-intent/:id`,
        environmentRouteMiddleware,
        this.confirmPayment.bind(this),
      );

      this.router.post(
        `${route}/cancel-intent/:id`,
        environmentRouteMiddleware,
        this.cancelPaymentIntent.bind(this),
      );

      this.router.post(
        `${route}/process-payment/:id`,
        environmentRouteMiddleware,
        this.processPayment.bind(this),
      );

      // Subscription plans
      this.router.post(
        `${route}/plans`,
        environmentRouteMiddleware,
        authenticate,
        this.createSubscriptionPlan.bind(this),
      );

      this.router.get(
        `${route}/plans`,
        environmentRouteMiddleware,
        authenticate,
        this.getSubscriptionPlans.bind(this),
      );

      this.router.get(
        `${route}/plan`,
        environmentRouteMiddleware,
        this.getPlan.bind(this),
      );

      this.router.patch(
        `${route}/plans/:id`,
        environmentRouteMiddleware,
        authenticate,
        this.updateSubscriptionPlan.bind(this),
      );

      // Customer subscription
      this.router.post(
        `${route}/plans/:planId/subscribe`,
        environmentRouteMiddleware,
        this.subscribe.bind(this),
      );

      // Subscription management
      this.router.post(
        `${route}/subscriptions/:id/cancel`,
        environmentRouteMiddleware,
        authenticate,
        this.cancelSubscription.bind(this),
      );

      this.router.post(
        `${route}/subscriptions/:id/pause`,
        environmentRouteMiddleware,
        authenticate,
        this.pauseSubscription.bind(this),
      );

      this.router.post(
        `${route}/subscriptions/:id/resume`,
        environmentRouteMiddleware,
        authenticate,
        this.resumeSubscription.bind(this),
      );

      // Refunds
      this.router.post(
        `${route}/refund`,
        environmentRouteMiddleware,
        authenticate,
        this.refundPayment.bind(this),
      );

      this.router.get(
        `${route}/get-refunds`,
        environmentRouteMiddleware,
        authenticate,
        this.getRefunds.bind(this),
      );

      this.router.get(
        `${route}/get-refund/:id`,
        environmentRouteMiddleware,
        authenticate,
        this.getRefundById.bind(this),
      );

      // Disputes
      this.router.post(
        `${route}/disputes/create`,
        environmentRouteMiddleware,
        this.createDispute.bind(this),
      );

      this.router.post(
        `${route}/disputes/:id/respond`,
        environmentRouteMiddleware,
        authenticate,
        this.submitDisputeResponse.bind(this),
      );

      this.router.get(
        `${route}/disputes`,
        environmentRouteMiddleware,
        authenticate,
        this.getDisputes.bind(this),
      );

      // Payouts
      this.router.get(
        `${route}/merchant/payouts`,
        environmentRouteMiddleware,
        authenticate,
        this.getPayouts.bind(this),
      );

      this.router.post(
        `${route}/merchant/initiate-payouts`,
        environmentRouteMiddleware,
        authenticate,
        this.initiatePayout.bind(this),
      );
    }

    // Live-only routes
    this.router.get(
      "/v1/live/merchant/payout-status",
      environmentRouteMiddleware,
      authenticate,
      this.getPayoutAccountStatus.bind(this),
    );

    this.router.post(
      "/v1/live/merchant/payout-account/onboarding-link",
      environmentRouteMiddleware,
      authenticate,
      this.createOnboardingLink.bind(this),
    );

    this.router.post(
      "/v1/live/merchant/payout-account/update-link",
      environmentRouteMiddleware,
      authenticate,
      this.createAccountUpdateLink.bind(this),
    );

    this.router.get(
      "/v1/get-provider-settings",
      authenticate,
      this.getProviderSettings.bind(this),
    );

    this.router.patch(
      "/v1/provider-settings",
      authenticate,
      this.updateProviderSettings.bind(this),
    );
  }

  private env(req: Request): Environment {
    if (req.pathEnvironment === "test") return Environment.TEST;

    if (req.pathEnvironment === "live") return Environment.LIVE;

    throw new Error("Request environment was not initialized");
  }

  private async createPaymentIntent(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const merchantId = req.merchant.id;
    // const pathEnv = req.pathEnvironment;
    // const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";
    const environment = this.env(req);
    const ipAddress =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
      req.socket.remoteAddress ||
      "";
    const rateIpKey = `rate:ip:create-intent:${ipAddress}`;
    const rateMerchantKey = `rate:merchant:${merchantId}:${environment}:create-intent`;
    // layer 1 - IP protection
    const ipAllowed = await this.redisClient.checkRateLimit(rateIpKey, 300, 60);

    if (!ipAllowed) {
      SecurityLogger.rateLimitExceeded(ipAddress, "/create-intent");
      return res.status(429).json({
        error: "Too many requests",
      });
    }

    // layer 2 - Merchant protection
    const merchantAllowed = await this.redisClient.checkRateLimit(
      rateMerchantKey,
      300,
      60,
    );

    if (!merchantAllowed) {
      SecurityLogger.rateLimitExceeded(merchantId, "/create-intent");

      return res.status(429).json({
        error: "Merchant rate limit exceeded",
      });
    }

    const idempotencyKey = req.headers["idempotency-key"] as string;

    if (!idempotencyKey) {
      return res.status(400).json({
        error: "Idempotency-Key header is required",
      });
    }

    const deviceFingerprint = getDeviceFingerprintFromHeaders(req);
    const userAgent = req.headers["user-agent"];

    try {
      const {
        amount,
        description,
        bankAccountNumber,
        senderName,
        merchantCustomerRef,
        metadata,
      } = req.body;

      if (!amount || amount <= 0) {
        return res.status(400).json({ error: "Valid amount is required" });
      }

      const result = await this.idempotency.process(
        idempotencyKey,
        `${merchantId}:${environment}:create-intent`,
        "/create-intent",
        req.body,
        () =>
          this.paymentService.createPaymentIntent(
            {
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
            },
            environment,
          ),
      );

      PaymentLogger.intentCreated(merchantId, result.id, Number(result.amount));

      res.status(201).json({
        success: true,
        environment,
        data: {
          paymentIntentId: result.id,
          amount: result.amount,
          currency: result.currency,
          status: result.status,
          expiresAt: result.expiresAt,
        },
      });
    } catch (error: any) {
      Logger.error("Failed to create payment intent", {
        error: error.message,
        merchantId,
        environment,
      });
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async createSubscriptionPlan(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const {
      name,
      description,
      amount,
      currency,
      interval,
      trialPeriodDays,
      setupFee,
      features,
    } = req.body;

    const pathEnv = req.pathEnvironment;
    const environment: Environment =
      pathEnv === "live" ? Environment.LIVE : Environment.TEST;
    try {
      const plan = await this.subscriptionPlanService.createPlan({
        merchantId: req.merchant.id,
        name,
        description,
        amount,
        currency: currency || "EUR",
        interval,
        environment,
        trialPeriodDays,
        setupFee,
        features,
      });

      res.status(201).json({
        success: true,
        data: plan,
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async getSubscriptionPlans(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }
    const pathEnv = req.pathEnvironment;
    const environment: Environment =
      pathEnv === "live" ? Environment.LIVE : Environment.TEST;
    const includeInactive = req.query.includeInactive === "true";
    try {
      const plans = await this.subscriptionPlanService.getPlans(
        req.merchant.id,
        environment,
        includeInactive,
      );
      return res.json({ success: true, environment: pathEnv, data: plans });
    } catch (error: any) {
      return res
        .status(400)
        .json({ success: false, environment: pathEnv, error: error.message });
    }
  }

  private async getPlan(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;

    const environment: Environment =
      pathEnv === "live" ? Environment.LIVE : Environment.TEST;

    const { planId } = req.query;

    if (typeof planId !== "string" || !planId) {
      return res.status(400).json({
        success: false,
        environment: pathEnv,
        error: "Plan ID is required",
      });
    }

    try {
      const plan = await this.subscriptionPlanService.getPlan(
        planId,
        environment,
      );

      return res.json({
        success: true,
        environment: pathEnv,
        data: plan,
      });
    } catch (error: any) {
      return res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async updateSubscriptionPlan(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({
        error: "Merchant access required",
      });
    }

    const { id } = req.params;

    const pathEnv = req.pathEnvironment;

    const environment: Environment =
      pathEnv === "live" ? Environment.LIVE : Environment.TEST;

    try {
      const plan = await this.subscriptionPlanService.updatePlan(
        id,
        req.merchant.id,
        environment,
        req.body,
      );

      return res.json({
        success: true,
        environment: pathEnv,
        data: plan,
      });
    } catch (error: any) {
      return res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async subscribe(req: Request, res: Response) {
    const { planId } = req.params;

    const { paymentMethod, customerRef, customerEmail, paymentDetails } =
      req.body;

    const pathEnv = req.pathEnvironment;

    const environment: Environment =
      pathEnv === "live" ? Environment.LIVE : Environment.TEST;

    const idempotencyKey = req.headers["idempotency-key"] as string;

    if (!idempotencyKey) {
      return res.status(400).json({
        error: "Idempotency-Key header is required",
      });
    }

    try {
      const planLocator =
        await this.customerSubscriptionService.getPlanLocator(planId);

      if (!planLocator) {
        return res.status(404).json({
          error: "Plan not found",
        });
      }

      if (planLocator.environment !== environment) {
        return res.status(404).json({
          error: "Plan not found",
        });
      }

      const ipAddress =
        (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
        req.socket.remoteAddress ||
        "";

      const deviceFingerprint = getDeviceFingerprintFromHeaders(req);

      const userAgent = req.headers["user-agent"];

      const result = await this.idempotency.process(
        idempotencyKey,
        `${planLocator.merchantId}:${pathEnv}:subscribe:${planId}`,
        "/subscribe",
        req.body,
        () =>
          this.customerSubscriptionService.createSubscription({
            planId,
            merchantUserId: planLocator.merchantUserId,
            customerRef,
            customerEmail,
            paymentMethod,
            paymentDetails,
            environment,
            ipAddress,
            userAgent,
            deviceFingerprint,
          }),
      );

      return res.status(201).json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      Logger.error("Failed to subscribe to plan", {
        error: error.message,
        planId,
        environment,
      });

      return res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async cancelSubscription(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const { id } = req.params;
    const { cancelAtPeriodEnd = true } = req.body;
    const pathEnv = req.pathEnvironment;
    const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";
    try {
      const result = await this.customerSubscriptionService.cancelSubscription(
        id,
        req.merchant.id,
        environment,
        cancelAtPeriodEnd,
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async pauseSubscription(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({
        error: "Merchant access required",
      });
    }

    const { id } = req.params;
    const { reason, resumeAt } = req.body;

    const pathEnv = req.pathEnvironment;
    const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";

    try {
      const result = await this.customerSubscriptionService.pauseSubscription(
        id,
        req.merchant.id,
        environment,
        reason,
        resumeAt ? new Date(resumeAt) : undefined,
      );

      return res.json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      return res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async resumeSubscription(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({
        error: "Merchant access required",
      });
    }

    const { id } = req.params;

    const pathEnv = req.pathEnvironment;
    const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";

    try {
      const result = await this.customerSubscriptionService.resumeSubscription(
        id,
        req.merchant.id,
        environment,
      );

      return res.json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      return res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  /**
   * Confirm payment intent
   * NO AUTH REQUIRED (customer confirms payment anonymously)
   */
  private async confirmPayment(req: Request, res: Response) {
    const ipAddress =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
      req.socket.remoteAddress ||
      "";

    const pathEnv = req.pathEnvironment;
    const rateIpKey = `rate:ip:confirm:${ipAddress}`;
    const ipAllowed = await this.redisClient.checkRateLimit(rateIpKey, 300, 60);

    if (!ipAllowed) {
      SecurityLogger.rateLimitExceeded(ipAddress, "/confirm-intent");

      return res.status(429).json({
        error: "Too many confirmation attempts",
      });
    }

    try {
      const result = await this.paymentService.confirmPaymentIntent(
        req.params.id,
        pathEnv,
      );

      res.json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      Logger.error(error);
      res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  /**
   * Cancel payment intent
   * NO AUTH REQUIRED (customer cancels checkout)
   */
  private async cancelPaymentIntent(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    const paymentIntentId = req.params.id;

    if (!paymentIntentId) {
      return res.status(400).json({
        success: false,
        error: "paymentIntentId is required",
      });
    }

    try {
      const result = await this.paymentService.cancelPaymentIntent(
        paymentIntentId,
        pathEnv,
      );

      res.json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      Logger.error("Failed to cancel payment intent", {
        error: error.message,
        paymentIntentId,
        environment: pathEnv,
      });

      res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  /**
   * Process payment
   * NO AUTH REQUIRED (customer completes payment anonymously)
   */
  private async processPayment(req: Request, res: Response) {
    const ipAddress =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
      req.socket.remoteAddress ||
      "";

    const pathEnv = req.pathEnvironment;
    const rateIpKey = `rate:ip:process:${ipAddress}`;

    const ipAllowed = await this.redisClient.checkRateLimit(rateIpKey, 300, 60);

    if (!ipAllowed) {
      SecurityLogger.rateLimitExceeded(ipAddress, "/process-payment");

      return res.status(429).json({
        error: "Too many requests",
      });
    }

    const idempotencyKey = req.headers["idempotency-key"] as string;

    if (!idempotencyKey) {
      return res.status(400).json({
        error: "Idempotency-Key header is required",
      });
    }

    try {
      const {
        paymentMethod,
        cardLast4,
        cardBrand,
        senderBankName,
        senderAccountLast4,
        simulation,
        provider,
        stripePaymentMethodId,
        adyenPaymentMethod,
      } = req.body;

      const paymentIntentId = req.params.id;

      if (!paymentIntentId)
        return res.status(400).json({ error: "PaymentIntentId required" });

      if (!paymentMethod)
        return res.status(400).json({ error: "paymentMethod is required" });

      PaymentLogger.paymentProcessing(paymentIntentId, paymentMethod);

      const result = await this.idempotency.process(
        idempotencyKey,
        `${paymentIntentId}:${pathEnv}:process-payment`,
        "/process-payment",
        req.body,
        () =>
          this.paymentService.processPayment(
            {
              paymentIntentId,
              paymentMethod,
              cardLast4,
              cardBrand,
              senderBankName,
              senderAccountLast4,
              ipAddress,
              userAgent: req.headers["user-agent"] || "",
              simulation,
              provider,
              stripePaymentMethodId,
              adyenPaymentMethod,
              deviceFingerprint: getDeviceFingerprintFromHeaders(req),
            },
            pathEnv,
          ),
      );

      if ((result as any).status === "requires_action") {
        const r = result as {
          status: "requires_action";
          provider: string;
          clientSecret?: string;
          actionPayload?: Record<string, any>;
          stripePaymentIntentId?: string;
        };

        return res.json({
          success: true,
          environment: pathEnv,
          data: {
            status: r.status,
            provider: r.provider,
            clientSecret: r.clientSecret,
            actionPayload: r.actionPayload,
          },
        });
      }
      PaymentLogger.paymentCompleted(
        paymentIntentId,
        result.transactionId,
        result.amount,
      );

      res.json({
        success: true,
        environment: pathEnv,
        data: {
          transactionId: result.transactionId,
          status: result.status,
          amount: result.amount,
          fee: result.fee,
          netAmount: result.netAmount,
          provider: result.provider,
          recommendedFallbackProvider: result.recommendedFallbackProvider,
          failureReason: result.failureReason,
          failureCode: result.failureCode,
          intelligence: result.intelligence,
        },
      });
    } catch (error: any) {
      PaymentLogger.paymentFailed(req.body.paymentIntentId, error.message);
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async getPayment(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    try {
      const result = await this.paymentService.getPublicPaymentIntent(
        req.params.id,
        pathEnv,
      );

      if (!result) {
        return res.status(404).json({ error: "Payment intent not found" });
      }

      res.json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  /**
   * Refund payment
   * REQUIRES MERCHANT AUTH
   */
  private async refundPayment(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const pathEnv = req.pathEnvironment;
    try {
      const { transactionId, amount, reason, notes } = req.body;

      if (!transactionId) {
        return res.status(400).json({ error: "transactionId is required" });
      }

      const result = await this.refundService.createRefund(
        {
          transactionId,
          amount,
          reason,
          notes,
        },
        pathEnv,
      );

      res.status(201).json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async getRefunds(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const pathEnv = req.pathEnvironment;
    try {
      const merchantId = req.merchant.id;
      const userId = req.user?.userId!;

      const filters = {
        status: req.query.status as string,
        transactionId: req.query.transactionId as string,
        startDate: req.query.startDate as string,
        endDate: req.query.endDate as string,
        limit: req.query.limit
          ? parseInt(req.query.limit as string)
          : undefined,
        offset: req.query.offset
          ? parseInt(req.query.offset as string)
          : undefined,
      };

      const result = await this.refundService.getRefunds(
        merchantId,
        userId,
        pathEnv,
        filters,
      );

      res.json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      Logger.error("Failed to fetch refunds", {
        error: error.message,
        environment: pathEnv,
      });
      res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async getRefundById(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const pathEnv = req.pathEnvironment;
    try {
      const merchantId = req.merchant.id;
      const userId = req.user?.userId!;
      const { id } = req.params;

      const refund = await this.refundService.getRefundById(
        id,
        merchantId,
        userId,
        pathEnv,
      );

      res.json({
        success: true,
        environment: pathEnv,
        data: refund,
      });
    } catch (error: any) {
      Logger.error("Failed to fetch refund", {
        error: error.message,
        environment: pathEnv,
      });
      res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async createDispute(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    try {
      const { transactionId, amount, reason } = req.body;

      if (!transactionId || !reason) {
        return res
          .status(400)
          .json({ error: "transactionId and reason are required" });
      }

      const result = await this.disputeService.createDispute(
        {
          transactionId,
          amount,
          reason,
        },
        pathEnv,
      );

      res.status(201).json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async submitDisputeResponse(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const pathEnv = req.pathEnvironment;
    try {
      const disputeId = req.params.id;
      const { response, evidenceIds } = req.body;

      if (!response) {
        return res.status(400).json({ error: "response is required" });
      }

      const result = await this.disputeService.submitDisputeResponse(
        disputeId,
        req.merchant.id,
        { response, evidenceIds },
        pathEnv,
      );

      res.status(200).json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async getDisputes(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const pathEnv = req.pathEnvironment;
    const merchantId = req.merchant.id;
    const status = req.query.status as
      | "OPEN"
      | "RESPONSE_SUBMITTED"
      | "UNDER_REVIEW"
      | "MERCHANT_WON"
      | "CUSTOMER_WON"
      | undefined;

    try {
      const disputes = await this.disputeService.getDisputes(
        merchantId,
        pathEnv,
        status,
      );

      res.json({
        success: true,
        environment: pathEnv,
        data: disputes,
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        environment: pathEnv,
        error: error.message,
      });
    }
  }

  private async getPayoutAccountStatus(req: Request, res: Response) {
    const merchantId = req.merchant?.id;
    const userId = req.user?.userId;
    const pathEnv = req.pathEnvironment;
    if (!userId || !merchantId)
      throw new Error("Merchant and User access required");

    if (pathEnv !== "live") {
      return res.status(400).json({
        error: "Stripe Connect account status is only available in live mode.",
      });
    }
    try {
      return res.json(
        await this.stripeConnectService.getConnectStatus(userId, merchantId),
      );
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  }

  private async createOnboardingLink(req: Request, res: Response) {
    const merchantId = req.merchant?.id;
    const userId = req.user?.userId;
    const pathEnv = req.pathEnvironment;

    if (!userId || !merchantId)
      throw new Error("Merchant and User access required");

    if (pathEnv !== "live") {
      return res.status(400).json({
        error: "Stripe Connect onboarding is only available in live mode.",
      });
    }
    try {
      const url = await this.stripeConnectService.createOnboardingLink(
        userId,
        merchantId,
      );
      return res.json({ url });
    } catch (err: any) {
      Logger.error("createOnboardingLink failed", {
        merchantId,
        error: err.message,
      });
      return res.status(400).json({ message: err.message });
    }
  }

  private async createAccountUpdateLink(req: Request, res: Response) {
    const merchantId = req.merchant?.id;
    const userId = req.user?.userId;
    const pathEnv = req.pathEnvironment;

    if (!userId || !merchantId) {
      throw new Error("Merchant and User access required");
    }

    if (pathEnv !== "live") {
      return res.status(400).json({
        error:
          "Stripe Connect account management is only available in live mode.",
      });
    }

    try {
      const url = await this.stripeConnectService.createAccountUpdateLink(
        userId,
        merchantId,
      );

      return res.json({ url });
    } catch (err: any) {
      Logger.error("createAccountUpdateLink failed", {
        merchantId,
        error: err.message,
      });

      return res.status(400).json({
        message: err.message,
      });
    }
  }

  private async getPayouts(req: Request, res: Response) {
    const merchantId = req.merchant?.id;
    const userId = req.user?.userId;
    const pathEnv = req.pathEnvironment;

    if (!userId || !merchantId)
      throw new Error("Merchant and User access required");

    try {
      return res.json(
        await this.payoutService.getPayouts(userId, merchantId, pathEnv),
      );
    } catch (err: any) {
      Logger.error("getPayouts failed", { merchantId, error: err.message });
      return res.status(400).json({ message: err.message });
    }
  }

  private async initiatePayout(req: Request, res: Response) {
    const merchantId = req.merchant?.id;
    const userId = req.user?.userId;

    if (!userId || !merchantId)
      throw new Error("Merchant and User access required");
    const pathEnv = req.pathEnvironment;
    const { amount } = req.body;

    if (amount === undefined || amount === null || amount === "") {
      return res.status(400).json({ message: "amount is required" });
    }
    try {
      const environment =
        pathEnv === "live" ? Environment.LIVE : Environment.TEST;
      const result = await this.payoutService.initiatePayout(
        userId,
        merchantId,
        {
          amount,
          environment,
        },
      );
      return res.status(201).json(result);
    } catch (err: any) {
      Logger.error("initiatePayout failed", { merchantId, error: err.message });
      if (err instanceof PayoutOnboardingIncompleteError) {
        return res.status(422).json({
          message: err.message,
          code: "ONBOARDING_INCOMPLETE",
        });
      }

      if (err instanceof InsufficientBalanceError) {
        return res.status(422).json({
          message: err.message,
          code: "INSUFFICIENT_BALANCE",
        });
      }
      return res.status(409).json({ message: err.message });
    }
  }

  private async getProviderSettings(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    try {
      const result = await this.paymentService.getProviderSettings(
        req.merchant.id,
        req.user.userId,
      );
      return res.json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  }

  private async updateProviderSettings(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const { providerRoutingMode, preferredProvider, enabledProviders } =
      req.body;

    try {
      const result = await this.paymentService.updateProviderSettings(
        req.merchant.id,
        req.user.userId,
        { providerRoutingMode, preferredProvider, enabledProviders },
      );
      return res.json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  }
}
