import { RiskHelper } from "./risk.helper";
import { ShardRouter } from "@shared/database/shard-router";
import { RiskInput, RiskResult } from "./risk.types";
import { RedisClient } from "@shared/database/redis";
export declare class RiskScoringService extends RiskHelper {
    private static shardRouter;
    private static redis;
    static initialize(shardRouter: ShardRouter, redis?: RedisClient): void;
    static readonly THRESHOLDS: {
        LOW: number;
        MEDIUM: number;
        HIGH: number;
    };
    private static readonly WEIGHTS;
    private static isPrivateOrLoopback;
    private static readonly HARD_BLOCK_FACTORS;
    private static isSyntheticTraffic;
    private static loadRiskContext;
    private static loadVelocityCounts;
    private static persistRiskScore;
    static calculateRiskScore(input: RiskInput, shardingKey: string): Promise<RiskResult>;
    private static scoreAmountWithExplanation;
    private static scoreVelocityFromCounts;
    private static scoreDeviceWithExplanation;
    private static scoreIPWithExplanation;
    private static scoreLocationWithExplanation;
    private static scoreActorHistoryWithExplanation;
}
export declare function buildRiskExplanation(riskScore: any): RiskResult;
