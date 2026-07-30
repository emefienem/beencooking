//
// Full-flow benchmark: create-intent -> confirm-intent -> process-payment.
// process-payment can't be tested in isolation — it needs a real, unconfirmed
// paymentIntentId, and each intent can only be processed once (locked +
// transaction-guarded in payment.service.ts). So each iteration builds its
// own intent, then times only the final process-payment call.

import http from "k6/http";
import { check, sleep } from "k6";
import { randomUUID } from "k6/crypto";
import { Trend, Rate, Counter } from "k6/metrics";

const processPaymentDuration = new Trend("process_payment_duration", true); // the number that matters
const setupDuration = new Trend("setup_create_confirm_duration", true); // for context only
const rateLimited = new Rate("rate_limited_429");
const setupFailures = new Counter("setup_failures");

export const options = {
  scenarios: {
    process_payment: {
      executor: "constant-vus",
      // process-payment is currently limited to:
      // - 300 requests / 60s per IP
      // - 1000 requests / 60s per merchant
      //
      // The default VU count is intentionally low because the benchmark is focused
      // on payment-processing latency rather than load testing. Increase VUs when
      // performing throughput or saturation testing.
      vus: Number(__ENV.VUS || 1),
      duration: __ENV.DURATION || "3m",
    },
  },
  thresholds: {
    process_payment_duration: ["p(95)<800"],
    rate_limited_429: ["rate<0.05"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3002";
const TOKEN = __ENV.AUTH_TOKEN;
const ENV_PATH = __ENV.PAYMENT_ENV || "test"; // process-payment simulation only works in 'test'

if (!TOKEN) {
  throw new Error("AUTH_TOKEN env var is required");
}

const authHeaders = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${TOKEN}`,
};

export default function () {
  const idempotencyKey = `${__VU}-${__ITER}-${Date.now()}-${Math.random()}`;
  const setupStart = Date.now();

  // 1. create-intent
  const createRes = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/create-intent`,
    JSON.stringify({
      amount: 100,
      description: "k6 process-payment benchmark",
    }),
    {
      headers: { ...authHeaders, "Idempotency-Key": idempotencyKey },

      tags: { name: "setup_create_intent" },
    },
  );

  if (createRes.status !== 201) {
    setupFailures.add(1);
    console.error(
      `create-intent failed: ${createRes.status} ${createRes.body}`,
    );
    sleep(1);
    return;
  }

  const paymentIntentId = JSON.parse(createRes.body).data.paymentIntentId;

  // 2. confirm-intent (moves REQUIRES_CONFIRMATION -> PROCESSING)
  const confirmRes = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/confirm-intent/${paymentIntentId}`,
    null,
    { headers: authHeaders, tags: { name: "setup_confirm_intent" } },
  );

  setupDuration.add(Date.now() - setupStart);

  if (confirmRes.status !== 200) {
    setupFailures.add(1);
    console.error(
      `confirm-intent failed: ${confirmRes.status} ${confirmRes.body}`,
    );
    sleep(1);
    return;
  }

  // 3. process-payment — this is the call being benchmarked
  const processRes = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/process-payment/${paymentIntentId}`,
    JSON.stringify({
      paymentMethod: "CARD",
      cardLast4: "4242",
      cardBrand: "VISA",
      // force success so latency isn't skewed by the random failure-rate
      // simulation baked into simulatePaymentGateway (only works in TEST env)
      simulation: { outcome: __ENV.FORCE_OUTCOME || "success" },
    }),
    {
      headers: {
        ...authHeaders,
        "Idempotency-Key": idempotencyKey,
      },
      tags: { name: "process_payment" },
    },
  );

  processPaymentDuration.add(processRes.timings.duration);

  const is429 = processRes.status === 429;
  rateLimited.add(is429);

  check(processRes, {
    "status is 200 (or expected 429)": (r) =>
      r.status === 200 || r.status === 429,
  });

  if (processRes.status !== 200 && processRes.status !== 429) {
    console.error(
      `process-payment failed: ${processRes.status} ${processRes.body}`,
    );
  }

  sleep(2);
}

export function handleSummary(data) {
  return {
    stdout: JSON.stringify(data, null, 2),
    "benchmarks/k6/results/process-payment-summary.json": JSON.stringify(data),
  };
}
