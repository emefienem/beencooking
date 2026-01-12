//backend/services/payment/src/middleware/idempotency.middleware.ts
import crypto from "crypto";
import { ShardRouter } from "@shared/database/shard-router";
import {
  IdempotencyConflictError,
  IdempotencyInProgressError,
} from "../errors/payment.errors";

export class IdempotencyMiddleware {
  constructor(private readonly shardRouter: ShardRouter) {}
  async process<T>(
    key: string,
    scopeId: string,
    endpoint: string,
    requestBody: unknown,
    operation: () => Promise<T>
  ) {
    const requestHash = this.hash(requestBody);
    const existing = await this.get(key, scopeId);

    if (existing) {
      if (existing.expiresAt < new Date()) {
        await this.delete(key, scopeId);
      } else {
        if (existing.requestHash !== requestHash)
          throw new IdempotencyConflictError();
        if (existing.response !== null) return existing.response as T;

        throw new IdempotencyInProgressError();
      }
    }

    this.store(key, scopeId, endpoint, requestHash);
    try {
      const response = await operation();
      await this.update(key, scopeId, response, 200);
      return response;
    } catch (error: any) {
      // await this.update(key, merchantId, { error: error.message }, 500);
      await this.delete(key, scopeId);
      throw error;
    }
  }

  private store(
    key: string,
    scopeId: string,
    endpoint: string,
    requestHash: string
  ) {
    return this.shardRouter.executeScoped(scopeId, (db) =>
      db.idempotencyKey.create({
        data: {
          key,
          scopeId,
          endpoint,
          requestHash,
          response: undefined,
          statusCode: null,
          expiresAt: new Date(Date.now() + 86400000),
        },
      })
    );
  }
  private get(key: string, scopeId: string) {
    return this.shardRouter.executeScoped(scopeId, (db) =>
      db.idempotencyKey.findUnique({
        where: { key_scopeId: { key, scopeId } },
      })
    );
  }

  private update(
    key: string,
    scopeId: string,
    response: any,
    statusCode: number
  ) {
    return this.shardRouter.executeScoped(scopeId, (db) =>
      db.idempotencyKey.update({
        where: { key_scopeId: { key, scopeId } },
        data: { response, statusCode },
      })
    );
  }

  private delete(key: string, scopeId: string) {
    return this.shardRouter.executeScoped(scopeId, (db) =>
      db.idempotencyKey.delete({
        where: { key_scopeId: { key, scopeId } },
      })
    );
  }
  private hash(body: unknown): string {
    return crypto
      .createHash("sha256")
      .update(JSON.stringify(body))
      .digest("hex");
  }
}
