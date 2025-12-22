// backend/services/merchant/src/types/merchant.types.ts
import { Environment } from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";

export interface VelocityLimit {
  maxDailyVolume: Decimal;
  maxMonthlyVolume: Decimal;
  maxDailyCount: number;
  maxMonthlyCount: number;
}

export interface VelocityCheckResult {
  allowed: boolean;
  reason?: string;
  details?: {
    dailyVolume?: number;
    monthlyVolume?: number;
    dailyCount?: number;
    monthlyCount?: number;
    maxDailyVolume?: number;
    maxMonthlyVolume?: number;
    maxDailyCount?: number;
    maxMonthlyCount?: number;
    environment?: Environment;
  };
}
