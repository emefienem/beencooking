// backend/services/merchant/src/service/velocity-check.service.ts
import { VelocityLimit, VelocityCheckResult } from "@shared/types/index.types";
import { PrismaClient, Environment } from "@shared/generated/prisma";

const prisma = new PrismaClient();

class VelocityCheckService {
  public async checkVelocityLimits(
    merchantId: string,
    amount: number,
    limits: VelocityLimit,
    environment?: Environment
  ): Promise<VelocityCheckResult> {
    const now = new Date();

    // Get daily stats
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);

    const whereClause: any = {
      merchantId,
      status: "SUCCEEDED",
      createdAt: { gte: dayStart },
    };

    // Filter by environment if provided
    if (environment) {
      whereClause.environment = environment;
    }

    const dailyStats = await prisma.transaction.aggregate({
      where: whereClause,
      _sum: { amount: true },
      _count: true,
    });

    const dailyVolume = dailyStats._sum.amount?.toNumber() || 0;
    const dailyCount = dailyStats._count;

    // Check daily volume
    if (dailyVolume + amount > limits.maxDailyVolume.toNumber()) {
      return {
        allowed: false,
        reason: `Daily volume limit exceeded for ${
          environment || "all environments"
        }`,
        details: {
          dailyVolume,
          maxDailyVolume: limits.maxDailyVolume.toNumber(),
          environment,
        },
      };
    }

    // Check daily count
    if (dailyCount + 1 > limits.maxDailyCount) {
      return {
        allowed: false,
        reason: `Daily transaction count limit exceeded for ${
          environment || "all environments"
        }`,
        details: {
          dailyCount,
          maxDailyCount: limits.maxDailyCount,
          environment,
        },
      };
    }

    // Get monthly stats
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const monthWhereClause: any = {
      merchantId,
      status: "SUCCEEDED",
      createdAt: { gte: monthStart },
    };

    if (environment) {
      monthWhereClause.environment = environment;
    }

    const monthlyStats = await prisma.transaction.aggregate({
      where: monthWhereClause,
      _sum: { amount: true },
      _count: true,
    });

    const monthlyVolume = monthlyStats._sum.amount?.toNumber() || 0;
    const monthlyCount = monthlyStats._count;

    // Check monthly volume
    if (monthlyVolume + amount > limits.maxMonthlyVolume.toNumber()) {
      return {
        allowed: false,
        reason: `Monthly volume limit exceeded for ${
          environment || "all environments"
        }`,
        details: {
          monthlyVolume,
          maxMonthlyVolume: limits.maxMonthlyVolume.toNumber(),
          environment,
        },
      };
    }

    // Check monthly count
    if (monthlyCount + 1 > limits.maxMonthlyCount) {
      return {
        allowed: false,
        reason: `Monthly transaction count limit exceeded for ${
          environment || "all environments"
        }`,
        details: {
          monthlyCount,
          maxMonthlyCount: limits.maxMonthlyCount,
          environment,
        },
      };
    }

    return { allowed: true };
  }
}

export const velocityCheckService = new VelocityCheckService();
