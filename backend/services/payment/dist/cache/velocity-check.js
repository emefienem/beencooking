"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.velocityCheckService = void 0;
class VelocityCheckService {
    async getVelocityStats(db, merchantId, environment) {
        const now = new Date();
        const dayStart = new Date(now);
        dayStart.setHours(0, 0, 0, 0);
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const baseWhere = { merchantId, status: "SUCCEEDED" };
        if (environment)
            baseWhere.environment = environment;
        const [dailyStats, monthlyStats] = await Promise.all([
            db.transaction.aggregate({
                where: { ...baseWhere, createdAt: { gte: dayStart } },
                _sum: { amount: true },
                _count: true,
            }),
            db.transaction.aggregate({
                where: { ...baseWhere, createdAt: { gte: monthStart } },
                _sum: { amount: true },
                _count: true,
            }),
        ]);
        return {
            dailyVolume: dailyStats._sum.amount?.toNumber() || 0,
            dailyCount: dailyStats._count,
            monthlyVolume: monthlyStats._sum.amount?.toNumber() || 0,
            monthlyCount: monthlyStats._count,
        };
    }
    checkAgainstLimits(stats, amount, limits, environment) {
        const { dailyVolume, dailyCount, monthlyVolume, monthlyCount } = stats;
        if (dailyVolume + amount > limits.maxDailyVolume.toNumber()) {
            return {
                allowed: false,
                reason: `Daily volume limit exceeded for ${environment || "all environments"}`,
                details: {
                    dailyVolume,
                    maxDailyVolume: limits.maxDailyVolume.toNumber(),
                    environment,
                },
            };
        }
        if (dailyCount + 1 > limits.maxDailyCount) {
            return {
                allowed: false,
                reason: `Daily transaction count limit exceeded for ${environment || "all environments"}`,
                details: {
                    dailyCount,
                    maxDailyCount: limits.maxDailyCount,
                    environment,
                },
            };
        }
        if (monthlyVolume + amount > limits.maxMonthlyVolume.toNumber()) {
            return {
                allowed: false,
                reason: `Monthly volume limit exceeded for ${environment || "all environments"}`,
                details: {
                    monthlyVolume,
                    maxMonthlyVolume: limits.maxMonthlyVolume.toNumber(),
                    environment,
                },
            };
        }
        if (monthlyCount + 1 > limits.maxMonthlyCount) {
            return {
                allowed: false,
                reason: `Monthly transaction count limit exceeded for ${environment || "all environments"}`,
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
exports.velocityCheckService = new VelocityCheckService();
