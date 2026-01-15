"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LimitedModeGuard = void 0;
class LimitedModeGuard {
    static async enforce(shardRouter, merchantUserId, merchantId, amount, limits) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const stats = await shardRouter.executeScoped(merchantUserId, async (db) => {
            const [sum, count] = await Promise.all([
                db.transaction.aggregate({
                    _sum: { amount: true },
                    where: {
                        merchantId,
                        status: "SUCCEEDED",
                        createdAt: { gte: today },
                    },
                }),
                db.transaction.count({
                    where: {
                        merchantId,
                        status: "SUCCEEDED",
                        createdAt: { gte: today },
                    },
                }),
            ]);
            return {
                total: Number(sum._sum.amount || 0),
                count,
            };
        });
        if (amount > limits.maxAmount) {
            throw new Error("Limited mode: per-transaction cap exceeded");
        }
        if (stats.total + amount > limits.dailyVolume) {
            throw new Error("Limited mode: daily volume exceeded");
        }
        if (stats.count + 1 > limits.dailyCount) {
            throw new Error("Limited mode: daily transaction count exceeded");
        }
    }
}
exports.LimitedModeGuard = LimitedModeGuard;
