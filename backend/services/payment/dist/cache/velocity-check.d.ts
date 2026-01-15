import { VelocityLimit, VelocityCheckResult } from "@shared/types/index.types";
import { Environment } from "@shared/generated/prisma";
declare class VelocityCheckService {
    checkVelocityLimits(merchantId: string, amount: number, limits: VelocityLimit, environment?: Environment): Promise<VelocityCheckResult>;
}
export declare const velocityCheckService: VelocityCheckService;
export {};
