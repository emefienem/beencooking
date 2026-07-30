"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IdempotencyMiddleware = void 0;
// backend/services/payment/src/middleware/idempotency.middleware.ts
const crypto_1 = __importDefault(require("crypto"));
const logger_1 = require("@shared/logger/logger");
const payment_errors_1 = require("../errors/payment.errors");
const fast_json_stable_stringify_1 = __importDefault(require("fast-json-stable-stringify"));
class IdempotencyMiddleware {
    constructor(shardRouter, redis) {
        this.shardRouter = shardRouter;
        this.redis = redis;
    }
    async process(key, scopeId, endpoint, requestBody, operation) {
        const requestHash = this.hash({ endpoint, body: requestBody });
        const recordKey = this.recordKey(scopeId, key);
        const lockKey = this.lockKey(scopeId, key);
        // one round trip: SET NX doubles as existence check + lock acquisition
        const lockValue = await this.redis.acquireLock(lockKey, 60);
        if (!lockValue) {
            // key already exists — figure out why
            const existingRaw = await this.redis.get(recordKey);
            const existing = existingRaw
                ? JSON.parse(existingRaw)
                : null;
            if (!existing) {
                // evicted between the failed lock and this GET — treat as retryable
                throw new payment_errors_1.IdempotencyInProgressError();
            }
            if (existing.requestHash !== requestHash) {
                throw new payment_errors_1.IdempotencyConflictError();
            }
            if (existing.response !== undefined) {
                return existing.response;
            }
            throw new payment_errors_1.IdempotencyInProgressError();
        }
        // we hold the key — store the in-progress marker, then run the operation
        const created = await this.redis.set(recordKey, JSON.stringify({ requestHash }), 86400);
        if (!created) {
            throw new Error(`Failed to create idempotency record for ${recordKey}`);
        }
        try {
            const response = await operation();
            logger_1.Logger.info("Operation completed", {
                paymentIntentId: response.id,
            });
            // fast path: caller unblocks as soon as Redis has the result
            // await this.redis.set(
            //   redisKey,
            //   JSON.stringify({ requestHash, response } as IdempotencyRecord),
            //   86400,
            // );
            const stored = await this.redis.set(recordKey, JSON.stringify({ requestHash, response }), 86400);
            if (!stored) {
                throw new Error(`Failed to persist idempotency response for ${recordKey}`);
            }
            // durability path: mirror to Postgres, doesn't block the caller
            this.persistToDbAsync(key, scopeId, endpoint, requestHash, response, 200).catch((err) => {
                logger_1.Logger.warn("Idempotency DB persistence failed", {
                    key,
                    scopeId,
                    error: err.message,
                });
            });
            return response;
        }
        catch (error) {
            // release so retries aren't stuck behind a failed attempt
            await this.redis.del(recordKey);
            throw error;
        }
    }
    recordKey(scopeId, key) {
        return `idem:${scopeId}:${key}`;
    }
    lockKey(scopeId, key) {
        return `idem-lock:${scopeId}:${key}`;
    }
    /**
     * mirrors the idempotency record to Postgres for durability/audit purposes.
     * Redis is the source of truth for the hot path; this is best-effort in
     * case Redis is flushed/restarted, or for reporting/debugging.
     */
    async persistToDbAsync(key, scopeId, endpoint, requestHash, response, statusCode) {
        await this.shardRouter.executeScoped(scopeId, async (db) => {
            await db.idempotencyKey.upsert({
                where: { key_scopeId: { key, scopeId } },
                create: {
                    key,
                    scopeId,
                    endpoint,
                    requestHash,
                    response: response,
                    statusCode,
                    expiresAt: new Date(Date.now() + 86400000),
                },
                update: {
                    response: response,
                    statusCode,
                },
            });
        });
    }
    hash(body) {
        return crypto_1.default
            .createHash("sha256")
            .update((0, fast_json_stable_stringify_1.default)(body))
            .digest("hex");
    }
}
exports.IdempotencyMiddleware = IdempotencyMiddleware;
