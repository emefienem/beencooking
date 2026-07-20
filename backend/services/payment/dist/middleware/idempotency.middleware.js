"use strict";
// //backend/services/payment/src/middleware/idempotency.middleware.ts
// import crypto from "crypto";
// import { ShardRouter } from "@shared/database/shard-router";
// import {
//   IdempotencyConflictError,
//   IdempotencyInProgressError,
// } from "../errors/payment.errors";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IdempotencyMiddleware = void 0;
// export class IdempotencyMiddleware {
//   constructor(private readonly shardRouter: ShardRouter) {}
//   async process<T>(
//     key: string,
//     scopeId: string,
//     endpoint: string,
//     requestBody: unknown,
//     operation: () => Promise<T>,
//   ) {
//     const requestHash = this.hash({ endpoint, body: requestBody });
//     const existing = await this.get(key, scopeId);
//     if (existing) {
//       if (existing.expiresAt < new Date()) {
//         await this.delete(key, scopeId);
//       } else {
//         if (existing.requestHash !== requestHash)
//           throw new IdempotencyConflictError();
//         if (existing.response !== null) return existing.response as T;
//         throw new IdempotencyInProgressError();
//       }
//     }
//     await this.store(key, scopeId, endpoint, requestHash);
//     try {
//       const response = await operation();
//       await this.update(key, scopeId, response, 200);
//       return response;
//     } catch (error: any) {
//       // await this.update(key, merchantId, { error: error.message }, 500);
//       await this.delete(key, scopeId);
//       throw error;
//     }
//   }
//   private store(
//     key: string,
//     scopeId: string,
//     endpoint: string,
//     requestHash: string,
//   ) {
//     return this.shardRouter.executeScoped(scopeId, (db) =>
//       db.idempotencyKey.create({
//         data: {
//           key,
//           scopeId,
//           endpoint,
//           requestHash,
//           response: undefined,
//           statusCode: null,
//           expiresAt: new Date(Date.now() + 86400000),
//         },
//       }),
//     );
//   }
//   private get(key: string, scopeId: string) {
//     return this.shardRouter.executeScoped(scopeId, (db) =>
//       db.idempotencyKey.findUnique({
//         where: { key_scopeId: { key, scopeId } },
//       }),
//     );
//   }
//   private update(
//     key: string,
//     scopeId: string,
//     response: any,
//     statusCode: number,
//   ) {
//     return this.shardRouter.executeScoped(scopeId, (db) =>
//       db.idempotencyKey.update({
//         where: { key_scopeId: { key, scopeId } },
//         data: { response, statusCode },
//       }),
//     );
//   }
//   private delete(key: string, scopeId: string) {
//     return this.shardRouter.executeScoped(scopeId, (db) =>
//       db.idempotencyKey.delete({
//         where: { key_scopeId: { key, scopeId } },
//       }),
//     );
//   }
//   private hash(body: unknown): string {
//     return crypto
//       .createHash("sha256")
//       .update(JSON.stringify(body))
//       .digest("hex");
//   }
// }
// backend/services/payment/src/middleware/idempotency.middleware.ts
const crypto_1 = __importDefault(require("crypto"));
const logger_1 = require("@shared/logger/logger");
const payment_errors_1 = require("../errors/payment.errors");
class IdempotencyMiddleware {
    constructor(shardRouter, redis) {
        this.shardRouter = shardRouter;
        this.redis = redis;
    }
    async process(key, scopeId, endpoint, requestBody, operation) {
        const requestHash = this.hash({ endpoint, body: requestBody });
        const redisKey = this.redisKey(scopeId, key);
        // one round trip: SET NX doubles as existence check + lock acquisition
        const lockValue = await this.redis.acquireLock(redisKey, 86400);
        if (!lockValue) {
            // key already exists — figure out why
            const existingRaw = await this.redis.get(redisKey);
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
        await this.redis.set(redisKey, JSON.stringify({ requestHash }), 86400);
        try {
            const response = await operation();
            // fast path: caller unblocks as soon as Redis has the result
            await this.redis.set(redisKey, JSON.stringify({ requestHash, response }), 86400);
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
            await this.redis.del(redisKey);
            throw error;
        }
    }
    redisKey(scopeId, key) {
        return `idem:${scopeId}:${key}`;
    }
    /**
     * Mirrors the idempotency record to Postgres for durability/audit purposes.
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
            .update(JSON.stringify(body))
            .digest("hex");
    }
}
exports.IdempotencyMiddleware = IdempotencyMiddleware;
