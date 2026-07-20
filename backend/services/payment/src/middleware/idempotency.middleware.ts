// backend/services/payment/src/middleware/idempotency.middleware.ts
import crypto from "crypto";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { Logger } from "@shared/logger/logger";
import {
  IdempotencyConflictError,
  IdempotencyInProgressError,
} from "../errors/payment.errors";

interface IdempotencyRecord {
  requestHash: string;
  response?: unknown;
}

export class IdempotencyMiddleware {
  constructor(
    private readonly shardRouter: ShardRouter,
    private readonly redis: RedisClient,
  ) {}

  async process<T>(
    key: string,
    scopeId: string,
    endpoint: string,
    requestBody: unknown,
    operation: () => Promise<T>,
  ): Promise<T> {
    const requestHash = this.hash({ endpoint, body: requestBody });
    const redisKey = this.redisKey(scopeId, key);

    // one round trip: SET NX doubles as existence check + lock acquisition
    const lockValue = await this.redis.acquireLock(redisKey, 86400);

    if (!lockValue) {
      // key already exists — figure out why
      const existingRaw = await this.redis.get(redisKey);
      const existing: IdempotencyRecord | null = existingRaw
        ? JSON.parse(existingRaw)
        : null;

      if (!existing) {
        // evicted between the failed lock and this GET — treat as retryable
        throw new IdempotencyInProgressError();
      }
      if (existing.requestHash !== requestHash) {
        throw new IdempotencyConflictError();
      }
      if (existing.response !== undefined) {
        return existing.response as T;
      }
      throw new IdempotencyInProgressError();
    }

    // we hold the key — store the in-progress marker, then run the operation
    await this.redis.set(
      redisKey,
      JSON.stringify({ requestHash } as IdempotencyRecord),
      86400,
    );

    try {
      const response = await operation();

      // fast path: caller unblocks as soon as Redis has the result
      await this.redis.set(
        redisKey,
        JSON.stringify({ requestHash, response } as IdempotencyRecord),
        86400,
      );

      // durability path: mirror to Postgres, doesn't block the caller
      this.persistToDbAsync(
        key,
        scopeId,
        endpoint,
        requestHash,
        response,
        200,
      ).catch((err) => {
        Logger.warn("Idempotency DB persistence failed", {
          key,
          scopeId,
          error: err.message,
        });
      });

      return response;
    } catch (error) {
      // release so retries aren't stuck behind a failed attempt
      await this.redis.del(redisKey);
      throw error;
    }
  }

  private redisKey(scopeId: string, key: string): string {
    return `idem:${scopeId}:${key}`;
  }

  /**
   * mirrors the idempotency record to Postgres for durability/audit purposes.
   * Redis is the source of truth for the hot path; this is best-effort in
   * case Redis is flushed/restarted, or for reporting/debugging.
   */
  private async persistToDbAsync(
    key: string,
    scopeId: string,
    endpoint: string,
    requestHash: string,
    response: unknown,
    statusCode: number,
  ): Promise<void> {
    await this.shardRouter.executeScoped(scopeId, async (db) => {
      await db.idempotencyKey.upsert({
        where: { key_scopeId: { key, scopeId } },
        create: {
          key,
          scopeId,
          endpoint,
          requestHash,
          response: response as any,
          statusCode,
          expiresAt: new Date(Date.now() + 86400000),
        },
        update: {
          response: response as any,
          statusCode,
        },
      });
    });
  }

  private hash(body: unknown): string {
    return crypto
      .createHash("sha256")
      .update(JSON.stringify(body))
      .digest("hex");
  }
}
