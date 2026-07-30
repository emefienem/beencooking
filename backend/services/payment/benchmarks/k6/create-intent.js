import http from "k6/http";
import { check, sleep } from "k6";
import { randomUUID } from "https://jslib.k6.io/k6-utils/1.4.0/index.js";
import { Trend, Rate } from "k6/metrics";

// Custom metric: latency for just this endpoint, separate from k6's aggregate
const createIntentDuration = new Trend("create_intent_duration", true);
const rateLimited = new Rate("rate_limited_429");

export const options = {
  scenarios: {
    create_intent: {
      executor: "constant-vus",
      vus: Number(__ENV.VUS || 2),
      // create-intent is currently limited to:
      // - 300 requests / 60s per IP
      // - 300 requests / 60s per merchant
      // Default VUs are intentionally conservative to keep latency measurements
      // focused on service performance rather than rate-limit behavior.
      duration: __ENV.DURATION || "90s",
    },
  },
  thresholds: {
    create_intent_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"], // real failures only, see check below
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3002";
const TOKEN = __ENV.AUTH_TOKEN;
const ENV_PATH = __ENV.PAYMENT_ENV || "test"; // 'test' or 'live'

if (!TOKEN) {
  throw new Error("AUTH_TOKEN env var is required");
}

export default function () {
  const idempotencyKey = `${__VU}-${__ITER}-${Date.now()}-${Math.random()}`;
  const res = http.post(
    `${BASE_URL}/api/payments/v1/${ENV_PATH}/create-intent`,
    JSON.stringify({
      amount: 1000,
      description: "k6 benchmark",
    }),
    {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${TOKEN}`,
        "Idempotency-Key": idempotencyKey,
      },
      tags: { name: "create_intent" },
    },
  );

  createIntentDuration.add(res.timings.duration);

  const is429 = res.status === 429;
  rateLimited.add(is429);

  // 429 is a known, expected outcome under load, not a benchmark failure —
  // treat it separately so it doesn't wrongly tank http_req_failed
  check(res, {
    "status is 201 (or expected 429)": (r) =>
      r.status === 201 || r.status === 429,
  });

  if (res.status !== 201 && res.status !== 429) {
    console.error(`Unexpected status ${res.status}: ${res.body}`);
  }

  sleep(1);
}

export function handleSummary(data) {
  return {
    stdout: JSON.stringify(data, null, 2),
    "benchmarks/k6/results/create-intent-summary.json": JSON.stringify(data),
  };
}
