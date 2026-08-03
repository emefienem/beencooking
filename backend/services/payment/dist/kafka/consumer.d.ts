import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
export declare class KafkaConsumer {
    private shardRouter;
    private redisClient;
    private kafka;
    private consumer;
    private connected;
    constructor(shardRouter: ShardRouter, redisClient: RedisClient);
    connect(): Promise<boolean>;
    disconnect(): Promise<void>;
    subscribe(topics: string[]): Promise<void>;
    private handleMessage;
    private handleRiskScore;
    private handleMerchantTierUpdate;
}
