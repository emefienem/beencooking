import { PrismaClient } from "../generated/prisma";
export type ShardOperation<T> = (db: PrismaClient) => Promise<T>;
export declare class ShardRouter {
    private readonly SHARDING_ENABLED;
    readonly SHARD_COUNT = 4;
    readonly shards: Map<number, PrismaClient<import("../generated/prisma").Prisma.PrismaClientOptions, never, import("../generated/prisma/runtime/library").DefaultArgs>>;
    private defaultClient;
    constructor();
    private initializeSingleDatabase;
    private initializeShards;
    private getShardIndex;
    getClient(entityId?: string): PrismaClient;
    execute<T>(operation: ShardOperation<T>, entityId?: string): Promise<T>;
    executeScoped<T>(entityId: string, operation: ShardOperation<T>): Promise<T>;
    executeGlobal<T>(operation: ShardOperation<T | null>): Promise<T | null>;
    executeAcrossShards<T>(operation: ShardOperation<T>): Promise<T[]>;
    executeAcrossShardsSettled<T>(operation: ShardOperation<T>): Promise<{
        results: T[];
        failedShards: number;
    }>;
    getShardCount(): number;
    getShardClient(index: number): PrismaClient | null;
    getAllShardClients(): PrismaClient[];
    getDefaultClient(): PrismaClient;
    disconnectAll(): Promise<void>;
}
//# sourceMappingURL=shard-router.d.ts.map