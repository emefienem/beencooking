import { ShardRouter } from "@shared/database/shard-router";
export declare class LimitedModeGuard {
    static enforce(shardRouter: ShardRouter, merchantUserId: string, merchantId: string, amount: number, limits: {
        maxAmount: number;
        dailyVolume: number;
        dailyCount: number;
    }): Promise<void>;
}
//# sourceMappingURL=limited.mode.guard.d.ts.map