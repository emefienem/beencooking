// backend/shared/src/database/shard-router.ts
import crypto from "crypto";
import { PrismaClient } from "../generated/prisma";
import { getPrismaShard } from "./prisma-shard";
import { Logger } from "../logger/logger";

export type ShardOperation<T> = (db: PrismaClient) => Promise<T>;
export class ShardRouter {
  private readonly SHARDING_ENABLED = process.env.SHARDING_ENABLED === "true";
  public readonly SHARD_COUNT = 4;
  public readonly shards = new Map<number, PrismaClient>();
  private defaultClient!: PrismaClient;

  constructor() {
    if (this.SHARDING_ENABLED) this.initializeShards();
    else this.initializeSingleDatabase();
  }

  private initializeSingleDatabase(): void {
    const url = process.env.DEFAULT_DATABASE_URL;

    if (!url) {
      throw new Error("DEFAULT_DATABASE_URL not configured");
    }

    this.defaultClient = new PrismaClient({
      datasources: { db: { url } },
      log: ["error", "warn"],
    });

    Logger.info("ShardRouter initialized in SINGLE_DB mode");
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

  private getShardIndex(entityId: string): number {
    const hash = crypto.createHash("md5").update(entityId).digest();
    return hash.readUInt32BE(0) % this.SHARD_COUNT;
  }

  public getClient(entityId?: string): PrismaClient {
    if (!this.SHARDING_ENABLED) {
      return this.defaultClient;
    }

    if (!entityId) {
      throw new Error("entityId required when sharding is enabled");
    }

    const index = this.getShardIndex(entityId);
    const shard = this.shards.get(index);

    if (!shard) {
      throw new Error(`Shard ${index} not found`);
    }

    return shard;
  }

  async execute<T>(
    // operation: (db: PrismaClient) => Promise<T>,
    operation: ShardOperation<T>,
    entityId?: string,
  ): Promise<T> {
    const db = this.getClient(entityId);

    try {
      return await operation(db);
    } catch (error) {
      Logger.error("Database operation failed", {
        entityId,
        shardingEnabled: this.SHARDING_ENABLED,
        error,
      });
      throw error;
    }
  }

  async executeScoped<T>(
    entityId: string,
    // operation: (db: PrismaClient) => Promise<T>
    operation: ShardOperation<T>,
  ): Promise<T> {
    return this.execute(operation, entityId);
  }

  // execute without routing (global lookup, admin ops)
  async executeGlobal<T>(
    // operation: (db: PrismaClient) => Promise<T | null>
    operation: ShardOperation<T | null>,
  ): Promise<T | null> {
    if (!this.SHARDING_ENABLED) {
      return operation(this.defaultClient);
    }

    for (const db of this.shards.values()) {
      try {
        const result = await operation(db);
        if (result) return result;
      } catch {
        continue;
      }
    }

    return null;
  }

  async executeAcrossShards<T>(operation: ShardOperation<T>): Promise<T[]> {
    if (!this.SHARDING_ENABLED) {
      return [await operation(this.defaultClient)];
    }

    return Promise.all(
      Array.from(this.shards.values()).map((db) => operation(db)),
    );
  }

  async executeAcrossShardsSettled<T>(operation: ShardOperation<T>): Promise<{
    results: T[];
    failedShards: number;
  }> {
    if (!this.SHARDING_ENABLED) {
      return {
        results: [await operation(this.defaultClient)],
        failedShards: 0,
      };
    }

    const results = await Promise.allSettled(
      Array.from(this.shards.values()).map((db) => operation(db)),
    );

    const successful: T[] = [];
    let failedShards = 0;

    for (const result of results) {
      if (result.status === "fulfilled") {
        successful.push(result.value);
      } else {
        failedShards++;

        Logger.error("Shard operation failed", {
          error: result.reason,
        });
      }
    }

    return {
      results: successful,
      failedShards,
    };
  }

  public getShardCount(): number {
    if (!this.SHARDING_ENABLED) {
      return 1; // Single database mode
    }
    return this.SHARD_COUNT;
  }

  public getShardClient(index: number): PrismaClient | null {
    if (!this.SHARDING_ENABLED) {
      return this.defaultClient;
    }
    return this.shards.get(index) || null;
  }

  public getAllShardClients(): PrismaClient[] {
    if (!this.SHARDING_ENABLED) {
      return [this.defaultClient];
    }
    return Array.from(this.shards.values());
  }

  public getDefaultClient(): PrismaClient {
    if (!this.SHARDING_ENABLED) {
      return this.defaultClient;
    }
    // In sharded mode, return the first shard or handle appropriately
    return this.shards.values().next().value || this.defaultClient;
  }

  // Only call on graceful shutdown
  async disconnectAll(): Promise<void> {
    if (this.SHARDING_ENABLED) {
      await Promise.all([...this.shards.values()].map((c) => c.$disconnect()));
    } else {
      await this.defaultClient.$disconnect();
    }

    Logger.info("All database connections closed");
  }
}
