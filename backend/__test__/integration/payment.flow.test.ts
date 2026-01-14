import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PaymentService } from "../../services/payment/src/service/payment.service";
import { AuthService } from "../../services/auth/src/service/auth.service";
import { WebhookService } from "../../services/webhook/src/service/webhook.service";
import { ShardRouter } from "../../shared/src/database/shard-router";
import { RedisClient } from "../../shared/src/database/redis";
import { KafkaProducer } from "../../services/payment/src/kafka/producer";
import { KafkaProducer as AuthKafka } from "../../services/auth/src/kafka/producer";
import crypto from "crypto";
import { PaymentFailureCode } from "../../services/payment/src/types/payment.types";

describe("Full Payment Lifecycle Integration Tests", () => {
  let paymentService: PaymentService;
  let authService: AuthService;
  let shardRouter: ShardRouter;
  let redis: RedisClient;
  let kafka: KafkaProducer;
  let authKafka: AuthKafka;

  let merchantId: string;
  let userId: string;
  let accessToken: string;

  beforeAll(async () => {
    // jnitializes services
    shardRouter = new ShardRouter();
    redis = new RedisClient();
    kafka = new KafkaProducer();
    authKafka = new AuthKafka();

    paymentService = new PaymentService(shardRouter, redis, kafka);
    authService = new AuthService(authKafka, redis, shardRouter);
    WebhookService.initialize(shardRouter, redis);

    // create test merchant
    const registration = await authService.register(
      {
        email: `test-${crypto.randomUUID()}@example.com`,
        password: "Test123!",
        role: "MERCHANT",
        country: "NG",
        businessName: "Test Business",
      },
      crypto.randomUUID()
    );

    userId = registration.userId;

    // ogin to get tokens
    const login = await authService.login(
      {
        email: registration.email,
        password: "Test123!",
      },
      crypto.randomUUID()
    );

    if (!login.user) throw new Error("No user");
    accessToken = login.accessToken;
    merchantId = login.user.merchant!.id;
  });

  afterAll(async () => {
    // Cleanup
    await shardRouter.disconnectAll();
    await redis.disconnect();
    await kafka.disconnect();
  });

  describe("Successful Payment Flow", () => {
    it("should complete full payment lifecycle", async () => {
      const intent = await paymentService.createPaymentIntent(
        {
          merchantId,
          amount: 100.0,
          description: "Test payment",
          ipAddress: "192.168.1.1",
          deviceFingerprint: "test-device-001",
          merchantCustomerRef: "customer-123",
        },
        "TEST"
      );

      expect(intent.id).toBeDefined();
      expect(intent.status).toBe("REQUIRES_CONFIRMATION");

      const confirmed = await paymentService.confirmPaymentIntent(
        intent.id,
        "test"
      );
      expect(confirmed.status).toBe("PROCESSING");

      const processed = await paymentService.processPayment(
        {
          paymentIntentId: intent.id,
          paymentMethod: "CARD",
          cardToken: "tok_test_success",
          cardLast4: "4242",
          cardBrand: "visa",
          ipAddress: "192.168.1.1",
          userAgent: "Mozilla/5.0",
        },
        "test"
      );

      expect(processed.status).toBe("SUCCEEDED");
      expect(processed.transactionId).toBeDefined();
      expect(processed.fee).toBeGreaterThan(0);
      expect(processed.netAmount).toBeLessThan(processed.amount);

      const merchant = await shardRouter.executeScoped(userId, (db) =>
        db.merchant.findUnique({ where: { id: merchantId } })
      );
      expect(Number(merchant!.testBalance)).toBeGreaterThan(0);

      const transaction = await shardRouter.executeScoped(userId, (db) =>
        db.transaction.findUnique({
          where: { id: processed.transactionId },
          include: { paymentIntent: true },
        })
      );
      expect(transaction).toBeDefined();
      expect(transaction!.status).toBe("SUCCEEDED");
      expect(transaction!.riskScore).toBeDefined();
    });
  });

  describe("Failed Payment Flow", () => {
    it("should handle payment failure correctly", async () => {
      const intent = await paymentService.createPaymentIntent(
        {
          merchantId,
          amount: 50.0,
          description: "Test failed payment",
          ipAddress: "192.168.1.1",
        },
        "TEST"
      );

      await paymentService.confirmPaymentIntent(intent.id, "test");

      const processed = await paymentService.processPayment(
        {
          paymentIntentId: intent.id,
          paymentMethod: "CARD",
          cardToken: "tok_test_fail",
          ipAddress: "192.168.1.1",
          simulation: {
            outcome: "fail",
            failureCode: PaymentFailureCode.CARD_DECLINED,
          },
        },
        "test"
      );

      expect(processed.status).toBe("FAILED");
      expect(processed.failureCode).toBe("CARD_DECLINED");

      const merchant = await shardRouter.executeScoped(userId, (db) =>
        db.merchant.findUnique({ where: { id: merchantId } })
      );
      expect(Number(merchant!.testBalance)).toBe(96.8); // From previous payment
    });
  });

  describe("Refund Flow", () => {
    it("should process full refund correctly", async () => {
      const intent = await paymentService.createPaymentIntent(
        {
          merchantId,
          amount: 75.0,
          description: "Test refund payment",
          ipAddress: "192.168.1.1",
        },
        "TEST"
      );
      await paymentService.confirmPaymentIntent(intent.id, "test");

      const processed = await paymentService.processPayment(
        {
          paymentIntentId: intent.id,
          paymentMethod: "CARD",
          cardToken: "tok_test_success",
          ipAddress: "192.168.1.1",
        },
        "test"
      );

      const balanceBefore = await shardRouter.executeScoped(userId, (db) =>
        db.merchant
          .findUnique({ where: { id: merchantId } })
          .then((m) => Number(m!.testBalance))
      );

      const refund = await paymentService.createRefund(
        {
          transactionId: processed.transactionId,
          reason: "Customer request",
          notes: "Full refund",
        },
        "test"
      );

      expect(refund.refund.status).toBe("SUCCEEDED");
      expect(Number(refund.refund.amount)).toBe(75.0);

      const balanceAfter = await shardRouter.executeScoped(userId, (db) =>
        db.merchant
          .findUnique({ where: { id: merchantId } })
          .then((m) => Number(m!.testBalance))
      );
      expect(balanceAfter).toBeLessThan(balanceBefore);
    });

    it("should prevent over-refunds", async () => {
      const intent = await paymentService.createPaymentIntent(
        {
          merchantId,
          amount: 100.0,
          description: "Partial refund test",
          ipAddress: "192.168.1.1",
        },
        "TEST"
      );
      await paymentService.confirmPaymentIntent(intent.id, "test");

      const processed = await paymentService.processPayment(
        {
          paymentIntentId: intent.id,
          paymentMethod: "CARD",
          cardToken: "tok_test_success",
          ipAddress: "192.168.1.1",
        },
        "test"
      );

      await paymentService.createRefund(
        {
          transactionId: processed.transactionId,
          amount: 30.0,
          reason: "Partial refund",
        },
        "test"
      );
      await paymentService.createRefund(
        {
          transactionId: processed.transactionId,
          amount: 40.0,
          reason: "Second partial refund",
        },
        "test"
      );

      await expect(
        paymentService.createRefund(
          {
            transactionId: processed.transactionId,
            amount: 50.0,
            reason: "Excess refund",
          },
          "test"
        )
      ).rejects.toThrow();
    });
  });

  describe("Dispute Flow", () => {
    it("should handle disputes correctly", async () => {
      const intent = await paymentService.createPaymentIntent(
        {
          merchantId,
          amount: 120.0,
          description: "Dispute test",
          ipAddress: "192.168.1.1",
        },
        "TEST"
      );
      await paymentService.confirmPaymentIntent(intent.id, "test");

      const processed = await paymentService.processPayment(
        {
          paymentIntentId: intent.id,
          paymentMethod: "CARD",
          cardToken: "tok_test_success",
          ipAddress: "192.168.1.1",
        },
        "test"
      );

      const balanceBefore = await shardRouter.executeScoped(userId, (db) =>
        db.merchant
          .findUnique({ where: { id: merchantId } })
          .then((m) => Number(m!.testBalance))
      );

      const dispute = await paymentService.createDispute(
        {
          transactionId: processed.transactionId,
          reason: "Unauthorized transaction",
        },
        "test"
      );
      expect(dispute.data.status).toBe("OPEN");

      const balanceAfterDispute = await shardRouter.executeScoped(
        userId,
        (db) =>
          db.merchant
            .findUnique({ where: { id: merchantId } })
            .then((m) => Number(m!.testBalance))
      );
      expect(balanceAfterDispute).toBeLessThan(balanceBefore);

      const resolved = await paymentService.resolveDispute(
        dispute.data.id,
        "LOST",
        "test"
      );
      expect(resolved.data.status).toBe("LOST");

      const balanceAfterResolution = await shardRouter.executeScoped(
        userId,
        (db) =>
          db.merchant
            .findUnique({ where: { id: merchantId } })
            .then((m) => Number(m!.testBalance))
      );
      expect(balanceAfterResolution).toBeGreaterThan(balanceAfterDispute);
    });
  });

  describe("Risk & Fraud Flow", () => {
    it("blocks high-risk payments", async () => {
      const intent = await paymentService.createPaymentIntent(
        {
          merchantId,
          amount: 10000.0,
          description: "High risk",
          ipAddress: "192.168.1.1",
        },
        "TEST"
      );
      await paymentService.confirmPaymentIntent(intent.id, "test");

      const result = await paymentService.processPayment(
        {
          paymentIntentId: intent.id,
          paymentMethod: "CARD",
          cardToken: "tok_test_success",
          ipAddress: "192.168.1.1",
        },
        "test"
      );

      expect(["FAILED", "REQUIRES_REVIEW"]).toContain(result.status);
    });
  });

  describe("Webhook Delivery", () => {
    it("sends webhooks for payment events", async () => {
      const intent = await paymentService.createPaymentIntent(
        {
          merchantId,
          amount: 85.0,
          description: "Webhook test",
          ipAddress: "192.168.1.1",
        },
        "TEST"
      );
      const webhooks = await WebhookService.getMerchantWebhooks(
        merchantId,
        userId,
        10
      );

      const intentWebhook = webhooks.find(
        (w) => w.event === "payment.intent.created"
      );
      expect(intentWebhook).toBeDefined();
    });
  });
});
