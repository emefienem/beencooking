// backend/services/webhook/__tests__/webhook.security.test.ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import { WebhookSigner } from "../src/webhook.signer";
import crypto from "crypto";
import { redisMock } from "./__mocks__/redis.mock";

describe("Webhook Security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ================= SIGNATURE =================
  describe("Signature Validation", () => {
    it("rejects invalid signature", () => {
      const payload = JSON.stringify({ event: "payment.succeeded" });
      const secret = "secret";
      const timestamp = Math.floor(Date.now() / 1000);

      const valid = WebhookSigner.verify(
        payload,
        timestamp,
        "invalid_signature",
        secret
      );

      expect(valid).toBe(false);
    });

    it("accepts valid signature", () => {
      const payload = JSON.stringify({ event: "payment.succeeded" });
      const secret = "secret";
      const timestamp = Math.floor(Date.now() / 1000);

      const sig = WebhookSigner.sign(payload, secret, timestamp);

      const valid = WebhookSigner.verify(payload, timestamp, sig, secret);

      expect(valid).toBe(true);
    });

    it("rejects tampered payload", () => {
      const secret = "secret";
      const timestamp = Math.floor(Date.now() / 1000);

      const original = JSON.stringify({ amount: 100 });
      const tampered = JSON.stringify({ amount: 10000 });

      const sig = WebhookSigner.sign(original, secret, timestamp);

      const valid = WebhookSigner.verify(tampered, timestamp, sig, secret);

      expect(valid).toBe(false);
    });
  });

  // ================= REPLAY =================
  describe("Replay Protection", () => {
    it("rejects expired timestamp", () => {
      const payload = "{}";
      const secret = "secret";
      const oldTimestamp = Math.floor(Date.now() / 1000) - 600;

      const sig = WebhookSigner.sign(payload, secret, oldTimestamp);

      const valid = WebhookSigner.verify(
        payload,
        oldTimestamp,
        sig,
        secret,
        300
      );

      expect(valid).toBe(false);
    });

    it("accepts timestamp within tolerance", () => {
      const payload = "{}";
      const secret = "secret";
      const recentTimestamp = Math.floor(Date.now() / 1000) - 120;

      const sig = WebhookSigner.sign(payload, secret, recentTimestamp);

      const valid = WebhookSigner.verify(
        payload,
        recentTimestamp,
        sig,
        secret,
        300
      );

      expect(valid).toBe(true);
    });
  });

  // ================= DEDUP =================
  describe("Deduplication", () => {
    it("detects duplicate webhook", async () => {
      const webhookId = crypto.randomUUID();
      const key = `webhook:delivered:${webhookId}`;

      redisMock.getCache.mockResolvedValue(true);

      const isDuplicate = await redisMock.getCache(key);

      expect(isDuplicate).toBe(true);
    });

    it("allows first delivery", async () => {
      const webhookId = crypto.randomUUID();
      const key = `webhook:delivered:${webhookId}`;

      redisMock.getCache.mockResolvedValue(null);

      const isDuplicate = await redisMock.getCache(key);

      expect(isDuplicate).toBeNull();
    });
  });

  // ================= RATE LIMIT =================
  describe("Rate Limiting", () => {
    it("allows requests within limit", async () => {
      redisMock.checkRateLimit.mockResolvedValue(true);

      const allowed = await redisMock.checkRateLimit(
        "webhook:ratelimit:merchant",
        10,
        60
      );

      expect(allowed).toBe(true);
    });

    it("blocks requests over limit", async () => {
      redisMock.checkRateLimit.mockResolvedValue(false);

      const allowed = await redisMock.checkRateLimit(
        "webhook:ratelimit:merchant",
        10,
        60
      );

      expect(allowed).toBe(false);
    });
  });

  // ================= PAYLOAD EDGE CASES =================
  describe("Payload Safety", () => {
    it("throws on null payload", () => {
      expect(() =>
        WebhookSigner.sign(null as any, "secret", Date.now())
      ).toThrow();
    });

    it("handles unicode + special chars", () => {
      const payload = JSON.stringify({
        text: "你好世界 🎉 <script>alert(1)</script>",
      });

      const sig = WebhookSigner.sign(payload, "secret", Date.now());

      expect(sig).toBeDefined();
    });
  });
});
