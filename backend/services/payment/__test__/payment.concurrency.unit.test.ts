import { describe, it, expect, beforeEach, vi } from "vitest";
import { PaymentService } from "../src/service/payment.service";
import crypto from "crypto";

// ---------------- MOCKS ----------------
const redisMock = {
  acquireLock: vi.fn(),
  releaseLock: vi.fn(),
  getCache: vi.fn(),
  cache: vi.fn(),
};

const shardRouterMock = {
  executeScoped: vi.fn(),
};

const kafkaMock = {
  publish: vi.fn(),
};

describe("Payment Concurrency (Unit)", () => {
  let paymentService: PaymentService;

  beforeEach(() => {
    vi.clearAllMocks();
    paymentService = new PaymentService(
      shardRouterMock as any,
      redisMock as any,
      kafkaMock as any
    );
  });

  it("prevents duplicate payment intent creation", async () => {
    redisMock.acquireLock
      .mockResolvedValueOnce("lock-1")
      .mockResolvedValueOnce(null);

    const input = {
      merchantId: crypto.randomUUID(),
      amount: 100,
      description: "Test",
      ipAddress: "127.0.0.1",
    };

    const results = await Promise.allSettled([
      paymentService.createPaymentIntent(input, "TEST"),
      paymentService.createPaymentIntent(input, "TEST"),
    ]);

    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    expect(succeeded).toBe(1);
    expect(failed).toBe(1);
  });

  it("ensures idempotency returns same result", async () => {
    const idempotencyKey = crypto.randomUUID();
    const cachedResult = { id: "pi_123" };

    redisMock.getCache.mockResolvedValueOnce(null);
    redisMock.cache.mockResolvedValueOnce(undefined);
    redisMock.getCache.mockResolvedValueOnce(cachedResult);

    const input = {
      merchantId: crypto.randomUUID(),
      amount: 100,
      ipAddress: "127.0.0.1",
      idempotencyKey,
    };

    const first = await paymentService.createPaymentIntent(input, "TEST");
    const second = await paymentService.createPaymentIntent(input, "TEST");

    expect(first.id).toBe(second.id);
  });
});
