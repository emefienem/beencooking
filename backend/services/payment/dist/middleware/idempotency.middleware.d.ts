import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
export declare class IdempotencyMiddleware {
    private readonly shardRouter;
    private readonly redis;
    constructor(shardRouter: ShardRouter, redis: RedisClient);
    process<T>(key: string, scopeId: string, endpoint: string, requestBody: unknown, operation: () => Promise<T>): Promise<T>;
    private recordKey;
    private lockKey;
    /**
     * mirrors the idempotency record to Postgres for durability/audit purposes.
     * Redis is the source of truth for the hot path; this is best-effort in
     * case Redis is flushed/restarted, or for reporting/debugging.
     */
    private persistToDbAsync;
    private hash;
}
