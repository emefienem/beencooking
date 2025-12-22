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
    merchantId: string,
    endpoint: string,
    requestBody: unknown,
    operation: () => Promise<T>
  ) {
    const requestHash = this.hash(requestBody);
    const existing = await this.get(key, merchantId);

    if (existing) {
      if (existing.expiresAt < new Date()) {
        await this.delete(key, merchantId);
      } else {
        if (existing.requestHash !== requestHash)
          throw new IdempotencyConflictError();
        if (existing.response !== null) return existing.response as T;

        throw new IdempotencyInProgressError();
      }
    }

    this.store(key, merchantId, endpoint, requestHash);
    try {
      const response = await operation();
      await this.update(key, merchantId, response, 200);
    } catch (error: any) {
      await this.update(key, merchantId, { error: error.message }, 500);
      throw error;
    }
  }

  private store(
    key: string,
    merchantId: string,
    endpoint: string,
    requestHash: string
  ) {
    return this.shardRouter.executeOnShard(merchantId, (db) =>
      db.idempotencyKey.create({
        data: {
          key,
          merchantId,
          endpoint,
          requestHash,
          response: undefined,
          statusCode: null,
          expiresAt: new Date(Date.now() + 86400000),
        },
      })
    );
  }
  private get(key: string, merchantId: string) {
    return this.shardRouter.executeOnShard(merchantId, (db) =>
      db.idempotencyKey.findUnique({
        where: { key_merchantId: { key, merchantId } },
      })
    );
  }

  private update(
    key: string,
    merchantId: string,
    response: any,
    statusCode: number
  ) {
    return this.shardRouter.executeOnShard(merchantId, (db) =>
      db.idempotencyKey.update({
        where: { key_merchantId: { key, merchantId } },
        data: { response, statusCode },
      })
    );
  }

  private delete(key: string, merchantId: string) {
    return this.shardRouter.executeOnShard(merchantId, (db) =>
      db.idempotencyKey.delete({
        where: { key_merchantId: { key, merchantId } },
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
