import { VelocityLimit, VelocityCheckResult } from "../types/index.types";
import { Environment, PrismaClient } from "../generated/prisma";
export interface VelocityStats {
    dailyVolume: number;
    dailyCount: number;
    monthlyVolume: number;
    monthlyCount: number;
}
declare class VelocityCheckService {
    getVelocityStats(db: PrismaClient, merchantId: string, environment?: Environment): Promise<VelocityStats>;
    checkAgainstLimits(stats: VelocityStats, amount: number, limits: VelocityLimit, environment?: Environment): VelocityCheckResult;
}
export declare const velocityCheckService: VelocityCheckService;
export {};
//# sourceMappingURL=velocity-check.d.ts.map