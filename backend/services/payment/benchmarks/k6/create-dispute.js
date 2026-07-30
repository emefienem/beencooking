//
// Full-flow benchmark: create-intent -> confirm-intent -> process-payment -> create-dispute.
// A dispute needs a SUCCEEDED transaction, and DisputeService rejects a
// transaction that already has an active dispute — so each iteration mints
// its own transaction via the full payment flow, then times only the final
// create-dispute call.
//
// NOTE: /disputes/create has no `authenticate` middleware in payment.ts —
// no Authorization header is sent on that call, matching the actual route.
// If that changes (it probably should, since only Stripe should trigger
// disputes in LIVE per the refund/dispute design doc), add the header back.

import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate, Counter } from "k6/metrics";

const createDisputeDuration = new Trend("create_dispute_duration", true); // the number that matters
const setupDuration = new Trend("setup_create_confirm_process_duration", true); // for context only
const setupFailures = new Counter("setup_failures");
const disputeFailures = new Counter("dispute_failures");

export const options = {
  scenarios: {
    create_dispute: {
      executor: "constant-vus",
      // No rate limit on /disputes/create itself — only bounded by the
      // 300/60s per-IP limit shared across create-intent/confirm/process
      // in the setup phase. Keep VUs modest so setup doesn't eat that budget.
      vus: Number(__ENV.VUS || 2),
      duration: __ENV.DURATION || "3m",
    },
  },
  thresholds: {
    create_dispute_duration: ["p(95)<500"],
    dispute_failures: ["count<1"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3002";
const TOKEN = __ENV.AUTH_TOKEN;
const ENV_PATH = __ENV.PAYMENT_ENV || "test"; // dispute creation only sensible against TEST-minted transactions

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

  // 1. create-intent (requires merchant auth + Idempotency-Key)
  const createRes = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/create-intent`,
    JSON.stringify({
      amount: 100,
      description: "k6 create-dispute benchmark",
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

  // 2. confirm-intent (no auth — customer-side)
  const confirmRes = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/confirm-intent/${paymentIntentId}`,
    null,
    { headers: authHeaders, tags: { name: "setup_confirm_intent" } },
  );

  if (confirmRes.status !== 200) {
    setupFailures.add(1);
    console.error(
      `confirm-intent failed: ${confirmRes.status} ${confirmRes.body}`,
    );
    sleep(1);
    return;
  }

  // 3. process-payment (force success so we reliably get a SUCCEEDED transaction)
  const processRes = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/process-payment/${paymentIntentId}`,
    JSON.stringify({
      paymentMethod: "CARD",
      cardLast4: "4242",
      cardBrand: "VISA",
      simulation: { outcome: "success" },
    }),
    {
      headers: { ...authHeaders, "Idempotency-Key": idempotencyKey },
      tags: { name: "setup_process_payment" },
    },
  );

  setupDuration.add(Date.now() - setupStart);

  if (processRes.status !== 200) {
    setupFailures.add(1);
    console.error(
      `process-payment failed: ${processRes.status} ${processRes.body}`,
    );
    sleep(1);
    return;
  }

  const transactionId = JSON.parse(processRes.body).data.transactionId;

  // 4. create-dispute — this is the call being benchmarked
  const disputeRes = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/disputes/create`,
    JSON.stringify({
      transactionId,
      amount: 100,
      reason: "k6 create-dispute benchmark",
    }),
    {
      headers: { "Content-Type": "application/json" }, // no auth on this route
      tags: { name: "create_dispute" },
    },
  );

  createDisputeDuration.add(disputeRes.timings.duration);

  check(disputeRes, {
    "status is 201": (r) => r.status === 201,
  });

  if (disputeRes.status !== 201) {
    disputeFailures.add(1);
    console.error(
      `create-dispute failed: ${disputeRes.status} ${disputeRes.body}`,
    );
  }

  sleep(2);
}

export function handleSummary(data) {
  return {
    stdout: JSON.stringify(data, null, 2),
    "benchmarks/k6/results/create-dispute-summary.json": JSON.stringify(data),
  };
}
