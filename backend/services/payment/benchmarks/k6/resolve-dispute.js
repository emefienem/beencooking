//
// Full-flow benchmark: create-intent -> confirm-intent -> process-payment ->
// create-dispute -> resolve-dispute. Each iteration mints its own transaction
// and dispute (resolveDispute rejects a dispute that isn't OPEN, so it can't
// be reused across iterations), then times only the final resolve call.

import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate, Counter } from "k6/metrics";

const resolveDisputeDuration = new Trend("resolve_dispute_duration", true); // the number that matters
const setupDuration = new Trend("setup_full_flow_plus_dispute_duration", true); // for context only
const setupFailures = new Counter("setup_failures");
const resolveFailures = new Counter("resolve_failures");

export const options = {
  scenarios: {
    resolve_dispute: {
      executor: "constant-vus",
      // No rate limit on /disputes/:id/resolve itself — bounded by the
      // 300/60s per-IP limit shared across the setup calls. Keep VUs modest.
      vus: Number(__ENV.VUS || 2),
      duration: __ENV.DURATION || "3m",
    },
  },
  thresholds: {
    resolve_dispute_duration: ["p(95)<500"],
    resolve_failures: ["count<1"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3002";
const TOKEN = __ENV.AUTH_TOKEN;
const ENV_PATH = __ENV.PAYMENT_ENV || "test";
// See bug note above — this is the service-level value, not the controller's
// ["WON","LOST"] allow-list.
const OUTCOME = __ENV.OUTCOME || "MERCHANT_WON"; // "MERCHANT_WON" | "CUSTOMER_WON"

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
      description: "k6 resolve-dispute benchmark",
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

  // 2. confirm-intent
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

  // 3. process-payment (force success)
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

  if (processRes.status !== 200) {
    setupFailures.add(1);
    console.error(
      `process-payment failed: ${processRes.status} ${processRes.body}`,
    );
    sleep(1);
    return;
  }

  const transactionId = JSON.parse(processRes.body).data.transactionId;

  // 4. create-dispute (no auth on this route — see create-dispute-benchmark.js)
  const disputeRes = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/disputes/create`,
    JSON.stringify({
      transactionId,
      amount: 100,
      reason: "k6 resolve-dispute benchmark",
    }),
    {
      headers: { "Content-Type": "application/json" },
      tags: { name: "setup_create_dispute" },
    },
  );

  setupDuration.add(Date.now() - setupStart);

  if (disputeRes.status !== 201) {
    setupFailures.add(1);
    console.error(
      `create-dispute (setup) failed: ${disputeRes.status} ${disputeRes.body}`,
    );
    sleep(1);
    return;
  }

  const disputeId = JSON.parse(disputeRes.body).data.id;

  // 5. resolve-dispute — this is the call being benchmarked
  const resolveRes = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/disputes/${disputeId}/resolve`,
    JSON.stringify({ outcome: OUTCOME }),
    {
      headers: authHeaders, // requires merchant auth
      tags: { name: "resolve_dispute" },
    },
  );

  resolveDisputeDuration.add(resolveRes.timings.duration);

  check(resolveRes, {
    "status is 200": (r) => r.status === 200,
  });

  if (resolveRes.status !== 200) {
    resolveFailures.add(1);
    console.error(
      `resolve-dispute failed: ${resolveRes.status} ${resolveRes.body}`,
    );
  }

  sleep(2);
}

export function handleSummary(data) {
  return {
    stdout: JSON.stringify(data, null, 2),
    "benchmarks/k6/results/resolve-dispute-summary.json": JSON.stringify(data),
  };
}
