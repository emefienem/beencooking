// backend/services/payment/src/controller/payment.ts
import { Router, Request, Response } from "express";
import { PaymentService } from "../service/payment.service";
import { KafkaProducer } from "../kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { Logger, PaymentLogger, SecurityLogger } from "@shared/logger/logger";
import { getDeviceFingerprintFromHeaders } from "@shared/utils/helper";
import { ShardRouter } from "@shared/database/shard-router";
import { authenticate } from "@shared/middleware/auth.middleware";
import { environmentRouteMiddleware } from "@shared/middleware/environment.middleware";
import { Environment } from "@shared/generated/prisma";
import { IdempotencyMiddleware } from "../middleware/idempotency.middleware";

export class PaymentController {
  public router: Router;
  private paymentService: PaymentService;
  private idempotency: IdempotencyMiddleware;

  constructor(
    private kafkaProducer: KafkaProducer,
    private redisClient: RedisClient,
    private shardRouter: ShardRouter
  ) {
    this.router = Router();
    this.paymentService = new PaymentService(
      shardRouter,
      redisClient,
      kafkaProducer
    );
    this.idempotency = new IdempotencyMiddleware(this.shardRouter);

    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    // ==================== TEST ENVIRONMENT ROUTES ====================
    this.router.post(
      "/v1/test/create-intent",
      environmentRouteMiddleware,
      authenticate,
      this.createPaymentIntent.bind(this)
    );
    this.router.get(
      "/v1/test/intents/:id",
      environmentRouteMiddleware,
      this.getPayment.bind(this)
    );
    this.router.post(
      "/v1/test/confirm-intent/:id",
      environmentRouteMiddleware,
      this.confirmPayment.bind(this)
    );
    this.router.post(
      "/v1/test/cancel-intent/:id",
      environmentRouteMiddleware,
      this.cancelPaymentIntent.bind(this)
    );
    this.router.post(
      "/v1/test/process-payment/:id",
      environmentRouteMiddleware,
      this.processPayment.bind(this)
    );
    this.router.post(
      "/v1/test/recover-intent/:id",
      environmentRouteMiddleware,
      this.recoverPayment.bind(this)
    );
    this.router.post(
      "/v1/test/refund",
      environmentRouteMiddleware,
      authenticate,
      this.refundPayment.bind(this)
    );
    this.router.get(
      "/v1/test/get-refunds",
      environmentRouteMiddleware,
      authenticate,
      this.getRefunds.bind(this)
    );
    this.router.get(
      "/v1/test/get-refund/:id",
      environmentRouteMiddleware,
      authenticate,
      this.getRefundById.bind(this)
    );
    this.router.post(
      "/v1/test/disputes/create",
      environmentRouteMiddleware,
      this.createDispute.bind(this)
    );
    this.router.post(
      "/v1/test/disputes/:id/resolve",
      environmentRouteMiddleware,
      authenticate,
      this.resolveDispute.bind(this)
    );
    this.router.get(
      "/v1/test/disputes",
      environmentRouteMiddleware,
      authenticate,
      this.getDisputes.bind(this)
    );

    // ==================== LIVE ENVIRONMENT ROUTES ====================
    this.router.post(
      "/v1/live/create-intent",
      environmentRouteMiddleware,
      authenticate,
      this.createPaymentIntent.bind(this)
    );
    this.router.get(
      "/v1/live/intents/:id",
      environmentRouteMiddleware,
      this.getPayment.bind(this)
    );
    this.router.post(
      "/v1/live/confirm-intent/:id",
      environmentRouteMiddleware,
      this.confirmPayment.bind(this)
    );
    this.router.post(
      "/v1/live/cancel-intent/:id",
      environmentRouteMiddleware,
      this.cancelPaymentIntent.bind(this)
    );
    this.router.post(
      "/v1/live/process-payment/:id",
      environmentRouteMiddleware,
      this.processPayment.bind(this)
    );
    this.router.post(
      "/v1/live/recover-intent/:id",
      environmentRouteMiddleware,
      this.recoverPayment.bind(this)
    );
    this.router.post(
      "/v1/live/refund",
      environmentRouteMiddleware,
      authenticate,
      this.refundPayment.bind(this)
    );
    this.router.get(
      "/v1/live/get-refunds",
      environmentRouteMiddleware,
      authenticate,
      this.getRefunds.bind(this)
    );

    this.router.get(
      "/v1/live/get-refund/:id",
      environmentRouteMiddleware,
      authenticate,
      this.getRefundById.bind(this)
    );
    this.router.post(
      "/v1/live/disputes/create",
      environmentRouteMiddleware,
      this.createDispute.bind(this)
    );
    this.router.post(
      "/v1/live/disputes/:id/resolve",
      environmentRouteMiddleware,
      authenticate,
      this.resolveDispute.bind(this)
    );
    this.router.get(
      "/v1/live/disputes",
      environmentRouteMiddleware,
      authenticate,
      this.getDisputes.bind(this)
    );
  }

  private async createPaymentIntent(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const merchantId = req.merchant.id;
    const pathEnv = req.pathEnvironment;
    const environment: Environment = pathEnv === "live" ? "LIVE" : "TEST";

    const ipAddress =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
      req.socket.remoteAddress ||
      "";

    const rateKey = `rate:create-intent:${merchantId}`;
    const allowed = await this.redisClient.checkRateLimit(rateKey, 50, 60);

    if (!allowed) {
      SecurityLogger.rateLimitExceeded(ipAddress, "/create-intent");
      return res.status(429).json({
        error: "Too many payment intent requests",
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

      const result = await this.paymentService.createPaymentIntent(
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
        environment
      );

      PaymentLogger.intentCreated(merchantId, result.id, Number(result.amount));

      res.status(201).json({
        success: true,
        environment: pathEnv,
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
        environment: pathEnv,
      });
      res.status(400).json({
        success: false,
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
    const rateKey = `rate:confirm:${ipAddress}`;
    const allowed = await this.redisClient.checkRateLimit(rateKey, 20, 60);

    if (!allowed) {
      SecurityLogger.rateLimitExceeded(ipAddress, "/confirm-intent");
      return res.status(429).json({
        error: "Too many confirmation attempts",
      });
    }

    try {
      const result = await this.paymentService.confirmPaymentIntent(
        req.params.id,
        pathEnv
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
        pathEnv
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
    const rateKey = `rate:process:${ipAddress}`;
    const allowed = await this.redisClient.checkRateLimit(rateKey, 5, 60);

    if (!allowed) {
      SecurityLogger.rateLimitExceeded(ipAddress, "/process-payment");
      return res.status(429).json({
        error: "Too many payment attempts",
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
      } = req.body;

      const paymentIntentId = req.params.id;

      if (!paymentIntentId)
        return res.status(400).json({ error: "paymentIntentId is required" });

      if (!paymentMethod)
        return res.status(400).json({ error: "paymentMethod is required" });

      PaymentLogger.paymentProcessing(paymentIntentId, paymentMethod);

      const result = await this.idempotency.process(
        idempotencyKey,
        paymentIntentId,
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
              deviceFingerprint: getDeviceFingerprintFromHeaders(req),
            },
            pathEnv
          )
      );

      PaymentLogger.paymentCompleted(
        paymentIntentId,
        result.transactionId,
        result.amount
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

  private async recoverPayment(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;

    try {
      const paymentIntentId = req.params.id;

      if (!paymentIntentId) {
        return res.status(400).json({
          success: false,
          error: "Payment Intent ID is required",
        });
      }

      const result = await this.paymentService.recoverPaymentIntent(
        paymentIntentId,
        pathEnv
      );

      res.json({
        success: true,
        environment: pathEnv,
        data: result,
      });
    } catch (error: any) {
      Logger.error("Failed to recover payment intent", {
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

  private async getPayment(req: Request, res: Response) {
    // if (!req.merchant) {
    //   return res.status(403).json({ error: "Merchant access required" });
    // }
    const pathEnv = req.pathEnvironment;
    try {
      const result = await this.paymentService.getPublicPaymentIntent(
        req.params.id,
        pathEnv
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

      const result = await this.paymentService.createRefund(
        {
          transactionId,
          amount,
          reason,
          notes,
        },
        pathEnv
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

      const result = await this.paymentService.getRefunds(
        merchantId,
        userId,
        pathEnv,
        filters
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

      const refund = await this.paymentService.getRefundById(
        id,
        merchantId,
        userId,
        pathEnv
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

      const result = await this.paymentService.createDispute(
        {
          transactionId,
          amount,
          reason,
        },
        pathEnv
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

  private async resolveDispute(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const pathEnv = req.pathEnvironment;
    try {
      const disputeId = req.params.id;
      const { outcome } = req.body;

      if (!disputeId || !outcome || !["WON", "LOST"].includes(outcome)) {
        return res
          .status(400)
          .json({ error: "Valid disputeId and outcome are required" });
      }

      const result = await this.paymentService.resolveDispute(
        disputeId,
        outcome,
        pathEnv
      );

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

  private async getDisputes(req: Request, res: Response) {
    if (!req.merchant) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const pathEnv = req.pathEnvironment;
    const merchantId = req.merchant.id;
    const status = req.query.status as "OPEN" | "WON" | "LOST" | undefined;

    try {
      const disputes = await this.paymentService.getDisputes(
        merchantId,
        pathEnv,
        status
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
}
