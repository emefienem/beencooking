import { ShardRouter } from "@shared/database/shard-router";
export declare class IdempotencyMiddleware {
    private readonly shardRouter;
    constructor(shardRouter: ShardRouter);
    process<T>(key: string, scopeId: string, endpoint: string, requestBody: unknown, operation: () => Promise<T>): Promise<T>;
    private store;
    private get;
    private update;
    private delete;
    private hash;
}
