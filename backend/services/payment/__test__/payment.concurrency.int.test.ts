import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PaymentService } from "../src/service/payment.service";
import { ShardRouter } from "../../../shared/src/database/shard-router";
import { RedisClient } from "../../../shared/src/database/redis";
import { KafkaProducer } from "../src/kafka/producer";
import crypto from "crypto";

describe("Payment Concurrency (Integration)", () => {
  let service: PaymentService;

  beforeAll(async () => {
    service = new PaymentService(
      new ShardRouter(),
      new RedisClient(),
      new KafkaProducer()
    );
  });

  it("prevents double confirmation under real concurrency", async () => {
    const paymentIntentId = crypto.randomUUID();

    const results = await Promise.allSettled([
      service.confirmPaymentIntent(paymentIntentId, "test"),
      service.confirmPaymentIntent(paymentIntentId, "test"),
    ]);

    const success = results.filter((r) => r.status === "fulfilled").length;
    expect(success).toBe(1);
  });
});
