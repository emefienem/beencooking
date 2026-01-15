import { ShardRouter } from "@shared/database/shard-router";
export declare class PaymentJobScheduler {
    private shardRouter;
    constructor(shardRouter: ShardRouter);
    start(): void;
    stop(): void;
    private cleanupExpiredIdempotencyKeys;
}
