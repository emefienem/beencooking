import { ShardRouter } from "@shared/database/shard-router";
import { KafkaProducer } from "../kafka/producer";
export declare class OutboxWorker {
    private shardRouter;
    private kafka;
    private intervalMs;
    private batchSizePerShard;
    private timer;
    private ticking;
    constructor(shardRouter: ShardRouter, kafka: KafkaProducer, intervalMs?: number, batchSizePerShard?: number);
    start(): void;
    stop(): void;
    private tick;
    private publishOne;
}
