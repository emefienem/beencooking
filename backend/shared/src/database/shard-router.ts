// backend/shared/src/database/shard-router.ts
import crypto from "crypto";
import { PrismaClient } from "../generated/prisma";
import { getPrismaShard } from "./prisma-shard";
import { Logger } from "../logger/logger";

export class ShardRouter {
  public readonly SHARD_COUNT = 4;
  public readonly shards = new Map<number, PrismaClient>();

  constructor() {
    this.initializeShards();
  }

  private initializeShards(): void {
    for (let i = 0; i < this.SHARD_COUNT; i++) {
      const shardUrl = process.env[`DATABASE_SHARD_${i}_URL`];

      if (!shardUrl) {
        throw new Error(`DATABASE_SHARD_${i}_URL not configured`);
      }

      const client = getPrismaShard(i, shardUrl);
      this.shards.set(i, client);

      Logger.info(`Shard ${i} initialized`);
    }
  }

  public getShardIndex(entityId: string): number {
    const hash = crypto.createHash("md5").update(entityId).digest();
    return hash.readUInt32BE(0) % this.SHARD_COUNT;
  }

  public getShard(entityId: string): PrismaClient {
    const index = this.getShardIndex(entityId);
    const shard = this.shards.get(index);

    if (!shard) {
      throw new Error(`Shard ${index} not found`);
    }

    return shard;
  }

  public async executeOnShard<T>(
    entityId: string,
    operation: (db: PrismaClient) => Promise<T>
  ): Promise<T> {
    const shardIndex = this.getShardIndex(entityId);
    const db = this.getShard(entityId);

    try {
      return await operation(db);
    } catch (error) {
      Logger.error("Shard operation failed", {
        entityId,
        shardIndex,
        error,
      });
      throw error;
    }
  }

  public async executeOnAnyShard<T>(
    operation: (db: PrismaClient) => Promise<T | null>
  ): Promise<T | null> {
    let lastError: unknown = null;
    for (const [index, db] of this.shards.entries()) {
      try {
        const result = await operation(db);
        if (result) return result;
      } catch (error: any) {
        lastError = error;
        Logger.warn("Shard unavailable skipping", {
          shardIndex: index,
          message: error.message,
        });
        continue;
      }
    }

    Logger.error("All shards unavailable", { lastError });
    return null;
  }

  // Only call on graceful shutdown
  async disconnectAll(): Promise<void> {
    await Promise.all(
      [...this.shards.values()].map((client) => client.$disconnect())
    );
    Logger.info("All shard connections closed");
  }
}
