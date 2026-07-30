"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminService = void 0;
// backend/services/admin/src/service/admin.service.ts
const prisma_1 = require("@shared/generated/prisma");
const logger_1 = require("@shared/logger/logger");
const global_prisma_1 = require("@shared/database/global-prisma");
const environment_resolver_1 = require("@shared/domain/environment/environment.resolver");
const domain_events_1 = require("@shared/domain/events/domain.events");
class AdminService {
    constructor(shardRouter, redis) {
        this.shardRouter = shardRouter;
        this.redis = redis;
        // Initialize default flags on service start
        this.initializeDefaultFlags().catch((err) => {
            logger_1.Logger.error("Failed to initialize default system flags", err);
        });
    }
    async initializeDefaultFlags() {
        const defaultFlags = [
            { key: "system:maintenance_mode", value: "false" },
            { key: "system:payments_enabled", value: "true" },
            { key: "system:risk_engine_enabled", value: "true" },
            { key: "system:webhooks_enabled", value: "true" },
        ];
        try {
            for (const flag of defaultFlags) {
                // Check if exists in database
                const existing = await global_prisma_1.GlobalPrisma.systemSetting.findUnique({
                    where: { key: flag.key },
                });
                if (!existing) {
                    // Create in database
                    await global_prisma_1.GlobalPrisma.systemSetting.create({
                        data: {
                            key: flag.key,
                            value: flag.value,
                        },
                    });
                    // Set in Redis cache
                    await this.tryRedisSet(flag.key, flag.value);
                    logger_1.Logger.info(`Initialized default flag: ${flag.key} = ${flag.value}`);
                }
                else {
                    // Sync to Redis cache
                    await this.tryRedisSet(flag.key, existing.value);
                }
            }
            logger_1.Logger.info("System flags initialized and synced to cache");
        }
        catch (error) {
            logger_1.Logger.error("Error initializing system flags", {
                error: error.message,
            });
            throw error;
        }
    }
    // ==================== SYSTEM FLAG MANAGEMENT (DB-BACKED) ====================
    async getSystemFlag(key, defaultValue = true) {
        // Try Redis first for performance
        try {
            if (this.redis.isConnected()) {
                const value = await this.redis.get(key);
                if (value !== null)
                    return value === "true";
            }
        }
        catch (err) {
            // Silently fail to database
        }
        // Fallback to database
        const setting = await global_prisma_1.GlobalPrisma.systemSetting.findUnique({
            where: { key },
        });
        if (!setting) {
            // Create default setting
            await global_prisma_1.GlobalPrisma.systemSetting.create({
                data: { key, value: defaultValue.toString() },
            });
            // Cache it
            await this.tryRedisSet(key, defaultValue.toString());
            return defaultValue;
        }
        // Cache for next time
        await this.tryRedisSet(key, setting.value);
        return setting.value === "true";
    }
    async setSystemFlag(key, value) {
        // Update database (source of truth)
        await global_prisma_1.GlobalPrisma.systemSetting.upsert({
            where: { key },
            update: { value: value.toString(), updatedAt: new Date() },
            create: { key, value: value.toString() },
        });
        // Update cache (optional)
        await this.tryRedisSet(key, value.toString());
    }
    async getSystemHealth() {
        const now = new Date();
        const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        const metrics = await this.shardRouter.executeGlobal(async (db) => {
            const [todayTxns, last7dTxns, last30dTxns, todaySuccess, last24hSuccess, last24hTotal, highRiskTxns, blockedFraud,] = await Promise.all([
                db.transaction.count({
                    where: { createdAt: { gte: last24h } },
                }),
                db.transaction.count({
                    where: { createdAt: { gte: last7d } },
                }),
                db.transaction.count({
                    where: { createdAt: { gte: last30d } },
                }),
                db.transaction.count({
                    where: {
                        createdAt: { gte: last24h },
                        status: prisma_1.TransactionStatus.SUCCEEDED,
                    },
                }),
                db.transaction.count({
                    where: {
                        createdAt: { gte: last24h },
                        status: prisma_1.TransactionStatus.SUCCEEDED,
                    },
                }),
                db.transaction.count({
                    where: { createdAt: { gte: last24h } },
                }),
                db.transaction.count({
                    where: {
                        riskLevel: { in: [prisma_1.RiskLevel.HIGH, prisma_1.RiskLevel.BLOCKED] },
                        createdAt: { gte: last24h },
                    },
                }),
                db.transaction.aggregate({
                    where: {
                        riskLevel: prisma_1.RiskLevel.BLOCKED,
                        createdAt: { gte: last30d },
                    },
                    _sum: { amount: true },
                    _count: true,
                }),
            ]);
            return {
                todayTxns,
                last7dTxns,
                last30dTxns,
                todaySuccess,
                last24hSuccess,
                last24hTotal,
                highRiskTxns,
                blockedFraud,
            };
        });
        // get system flags from database (with Redis cache)
        const [maintenanceMode, paymentsEnabled, riskEngineEnabled, webhooksEnabled,] = await Promise.all([
            this.getSystemFlag("system:maintenance_mode", false),
            this.getSystemFlag("system:payments_enabled", true),
            this.getSystemFlag("system:risk_engine_enabled", true),
            this.getSystemFlag("system:webhooks_enabled", true),
        ]);
        const dbHealth = await this.checkDatabaseHealth();
        const queueHealth = await this.checkQueueHealth();
        const apiMetrics = await this.getApiMetrics();
        if (!metrics)
            throw new Error("No metrics found");
        const overallSuccess = metrics.last30dTxns > 0
            ? (metrics.todaySuccess / metrics.last30dTxns) * 100
            : 0;
        const last24hRate = metrics.last24hTotal > 0
            ? (metrics.last24hSuccess / metrics.last24hTotal) * 100
            : 0;
        return {
            transactions: {
                today: metrics.todayTxns,
                last7Days: metrics.last7dTxns,
                last30Days: metrics.last30dTxns,
            },
            successRate: {
                overall: Math.round(overallSuccess * 100) / 100,
                last24h: Math.round(last24hRate * 100) / 100,
            },
            riskMetrics: {
                highRiskCount: metrics.highRiskTxns,
                fraudBlocked: metrics.blockedFraud._count || 0,
                fraudBlockedValue: Number(metrics.blockedFraud._sum.amount || 0),
            },
            apiMetrics,
            systemStatus: {
                maintenanceMode,
                paymentsEnabled,
                riskEngineEnabled,
                webhooksEnabled,
                database: dbHealth,
                queues: queueHealth,
                uptime: process.uptime(),
                timestamp: new Date().toISOString(),
            },
        };
    }
    async checkDatabaseHealth() {
        try {
            const start = Date.now();
            const shards = this.shardRouter.getShardCount();
            for (let i = 0; i < shards; i++) {
                const client = this.shardRouter.getShardClient(i);
                if (client) {
                    await client.$queryRaw `SELECT 1`;
                }
            }
            await global_prisma_1.GlobalPrisma.$queryRaw `SELECT 1`;
            return {
                status: "healthy",
                latency: `${Date.now() - start}ms`,
                shards,
                timestamp: new Date().toISOString(),
            };
        }
        catch (error) {
            return {
                status: "unhealthy",
                error: error.message,
                timestamp: new Date().toISOString(),
            };
        }
    }
    async checkQueueHealth() {
        try {
            const isHealthy = await this.redis.isHealthy();
            return {
                status: isHealthy ? "healthy" : "degraded",
                redis: isHealthy,
                timestamp: new Date().toISOString(),
            };
        }
        catch (error) {
            return {
                status: "unhealthy",
                error: error.message,
                timestamp: new Date().toISOString(),
            };
        }
    }
    async getApiMetrics() {
        // try cache first
        const cached = await this.tryRedisGet("api:metrics");
        if (cached) {
            return JSON.parse(cached);
        }
        // fallback to database or default
        const metrics = await global_prisma_1.GlobalPrisma.apiMetric.findFirst({
            orderBy: { createdAt: "desc" },
        });
        return (metrics || {
            errorRate5xx: 0,
            errorRate4xx: 0,
            avgLatencyMs: 0,
            p95LatencyMs: 0,
            requestsPerMinute: 0,
        });
    }
    async getEarlyAccessRequests(filters) {
        const limit = filters.limit || 50;
        const offset = filters.offset || 0;
        const where = {};
        if (filters.role)
            where.role = filters.role;
        if (filters.country)
            where.country = filters.country;
        if (filters.search) {
            where.OR = [
                { email: { contains: filters.search, mode: "insensitive" } },
                { message: { contains: filters.search, mode: "insensitive" } },
            ];
        }
        if (filters.startDate || filters.endDate) {
            where.createdAt = {};
            if (filters.startDate)
                where.createdAt.gte = filters.startDate;
            if (filters.endDate)
                where.createdAt.lte = filters.endDate;
        }
        const [requests, total] = await Promise.all([
            global_prisma_1.GlobalPrisma.earlyAccessRequest.findMany({
                where,
                take: limit,
                skip: offset,
                orderBy: { createdAt: "desc" },
            }),
            global_prisma_1.GlobalPrisma.earlyAccessRequest.count({ where }),
        ]);
        return { requests, total, limit, offset };
    }
    async getEarlyAccessStats() {
        const [total, byRole, byCountry, last7Days, last30Days] = await Promise.all([
            global_prisma_1.GlobalPrisma.earlyAccessRequest.count(),
            global_prisma_1.GlobalPrisma.earlyAccessRequest.groupBy({
                by: ["role"],
                _count: true,
            }),
            global_prisma_1.GlobalPrisma.earlyAccessRequest.groupBy({
                by: ["country"],
                _count: true,
                orderBy: {
                    _count: {
                        country: "desc",
                    },
                },
                take: 10,
            }),
            global_prisma_1.GlobalPrisma.earlyAccessRequest.count({
                where: {
                    createdAt: {
                        gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                    },
                },
            }),
            global_prisma_1.GlobalPrisma.earlyAccessRequest.count({
                where: {
                    createdAt: {
                        gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                    },
                },
            }),
        ]);
        return {
            total,
            last7Days,
            last30Days,
            byRole: byRole.map((r) => ({
                role: r.role,
                count: r._count,
            })),
            byCountry: byCountry.map((c) => ({
                country: c.country,
                count: c._count,
            })),
        };
    }
    async exportEarlyAccessRequests(filters) {
        const where = {};
        if (filters?.role)
            where.role = filters.role;
        if (filters?.country)
            where.country = filters.country;
        if (filters?.startDate || filters?.endDate) {
            where.createdAt = {};
            if (filters.startDate)
                where.createdAt.gte = filters.startDate;
            if (filters.endDate)
                where.createdAt.lte = filters.endDate;
        }
        const requests = await global_prisma_1.GlobalPrisma.earlyAccessRequest.findMany({
            where,
            orderBy: { createdAt: "desc" },
        });
        // Convert to CSV format
        const headers = ["Email", "Role", "Country", "Message", "Created At"];
        const rows = requests.map((r) => [
            r.email,
            r.role,
            r.country,
            r.message || "",
            r.createdAt.toISOString(),
        ]);
        return { headers, rows, total: requests.length };
    }
    async toggleMaintenanceMode(enabled, adminId) {
        await this.setSystemFlag("system:maintenance_mode", enabled);
        logger_1.AuditLogger.audit("system.maintenance_mode.toggled", {
            actor: adminId,
            actorType: "ADMIN",
            metadata: { enabled },
        });
        return { maintenanceMode: enabled };
    }
    async togglePayments(enabled, adminId) {
        await this.setSystemFlag("system:payments_enabled", enabled);
        logger_1.AuditLogger.audit("system.payments.toggled", {
            actor: adminId,
            actorType: "ADMIN",
            metadata: { enabled },
        });
        return { paymentsEnabled: enabled };
    }
    async toggleRiskEngine(enabled, adminId) {
        await this.setSystemFlag("system:risk_engine_enabled", enabled);
        logger_1.AuditLogger.audit("system.risk_engine.toggled", {
            actor: adminId,
            actorType: "ADMIN",
            metadata: { enabled },
        });
        return { riskEngineEnabled: enabled };
    }
    async toggleWebhooks(enabled, adminId) {
        await this.setSystemFlag("system:webhooks_enabled", enabled);
        logger_1.AuditLogger.audit("system.webhooks.toggled", {
            actor: adminId,
            actorType: "ADMIN",
            metadata: { enabled },
        });
        return { webhooksEnabled: enabled };
    }
    // ==================== MERCHANT MANAGEMENT ====================
    async searchMerchants(filters) {
        const limit = filters.limit || 50;
        const offset = filters.offset || 0;
        return this.shardRouter.executeGlobal(async (db) => {
            const where = {};
            if (filters.merchantId)
                where.id = filters.merchantId;
            if (filters.name) {
                where.businessName = { contains: filters.name, mode: "insensitive" };
            }
            if (filters.tier)
                where.tier = filters.tier;
            if (filters.kycStatus)
                where.kycStatus = filters.kycStatus;
            if (filters.status === "suspended")
                where.isSuspended = true;
            else if (filters.status === "active")
                where.isSuspended = false;
            let merchants;
            if (filters.email) {
                const globalUsers = await global_prisma_1.GlobalPrisma.globalUser.findMany({
                    where: {
                        email: { contains: filters.email, mode: "insensitive" },
                        role: "MERCHANT",
                    },
                    select: { id: true },
                });
                const userIds = globalUsers.map((u) => u.id);
                merchants = await db.merchant.findMany({
                    where: { ...where, userId: { in: userIds } },
                    include: {
                        user: { select: { id: true } },
                        _count: {
                            select: {
                                transactions: true,
                                paymentIntents: true,
                            },
                        },
                    },
                    take: limit,
                    skip: offset,
                    orderBy: { createdAt: "desc" },
                });
            }
            else {
                merchants = await db.merchant.findMany({
                    where,
                    include: {
                        user: { select: { id: true } },
                        _count: {
                            select: {
                                transactions: true,
                                paymentIntents: true,
                            },
                        },
                    },
                    take: limit,
                    skip: offset,
                    orderBy: { createdAt: "desc" },
                });
            }
            const userIds = merchants.map((m) => m.userId);
            const globalUsers = await global_prisma_1.GlobalPrisma.globalUser.findMany({
                where: { id: { in: userIds } },
                select: { id: true, email: true },
            });
            const emailMap = new Map(globalUsers.map((u) => [u.id, u.email]));
            return merchants.map((m) => ({
                id: m.id,
                userId: m.userId,
                email: emailMap.get(m.userId),
                businessName: m.businessName,
                businessCountry: m.businessCountry,
                tier: m.tier,
                kycStatus: m.kycStatus,
                isVerified: m.isVerified,
                isSuspended: m.isSuspended,
                suspendedReason: m.suspendedReason,
                liveBalance: Number(m.liveBalance),
                testBalance: Number(m.testBalance),
                transactionCount: m._count.transactions,
                paymentIntentCount: m._count.paymentIntents,
                createdAt: m.createdAt,
            }));
        });
    }
    async getMerchantProfile(merchantId) {
        const merchant = await this.shardRouter.executeGlobal(async (db) => {
            return db.merchant.findUnique({
                where: { id: merchantId },
                include: {
                    apiKeys: {
                        select: {
                            id: true,
                            name: true,
                            environment: true,
                            isRevoked: true,
                            createdAt: true,
                            lastUsedAt: true,
                        },
                    },
                    _count: {
                        select: {
                            transactions: true,
                            paymentIntents: true,
                            refunds: true,
                            dispute: true,
                        },
                    },
                },
            });
        });
        if (!merchant)
            throw new Error("Merchant not found");
        const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: { id: merchant.userId },
            select: { email: true, isActive: true },
        });
        const fraudStats = await this.shardRouter.executeScoped(merchant.userId, async (db) => {
            const [highRisk, blocked] = await Promise.all([
                db.transaction.count({
                    where: {
                        merchantId,
                        riskLevel: prisma_1.RiskLevel.HIGH,
                    },
                }),
                db.transaction.count({
                    where: {
                        merchantId,
                        riskLevel: prisma_1.RiskLevel.BLOCKED,
                    },
                }),
            ]);
            return { highRisk, blocked };
        });
        const mode = environment_resolver_1.EnvironmentResolver.resolve(merchant);
        return {
            id: merchant.id,
            userId: merchant.userId,
            email: globalUser?.email,
            isActive: globalUser?.isActive,
            businessName: merchant.businessName,
            businessCountry: merchant.businessCountry,
            businessType: merchant.businessType,
            tier: merchant.tier,
            kycStatus: merchant.kycStatus,
            isVerified: merchant.isVerified,
            isSuspended: merchant.isSuspended,
            suspendedAt: merchant.suspendedAt,
            suspendedReason: merchant.suspendedReason,
            flaggedReason: merchant.flaggedReason,
            flaggedBy: merchant.flaggedBy,
            flaggedAt: merchant.flaggedAt,
            payoutsHeld: merchant.payoutsHeld,
            payoutsHeldReason: merchant.payoutsHeldReason,
            limitedLive: merchant.limitedLive,
            liveBalance: Number(merchant.liveBalance),
            testBalance: Number(merchant.testBalance),
            heldBalance: Number(merchant.heldBalance),
            mode,
            modeDescription: environment_resolver_1.EnvironmentResolver.getModeDescription(mode),
            webhookUrlTest: merchant.webhookUrlTest,
            webhookUrlLive: merchant.webhookUrlLive,
            webhookVerifiedTest: merchant.webhookVerifiedTest,
            webhookVerifiedLive: merchant.webhookVerifiedLive,
            apiKeys: merchant.apiKeys,
            stats: {
                totalTransactions: merchant._count.transactions,
                totalPaymentIntents: merchant._count.paymentIntents,
                totalRefunds: merchant._count.refunds,
                totalDisputes: merchant._count.dispute,
                highRiskTransactions: fraudStats.highRisk,
                blockedTransactions: fraudStats.blocked,
            },
            createdAt: merchant.createdAt,
            verifiedAt: merchant.verifiedAt,
        };
    }
    async suspendMerchant(merchantId, reason, adminId) {
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { userId: true },
            });
            if (!merchant)
                return null;
            return merchant;
        });
        if (!result)
            throw new Error("Merchant not found");
        await this.shardRouter.executeScoped(result.userId, async (db) => {
            await db.merchant.update({
                where: { id: merchantId },
                data: {
                    isSuspended: true,
                    suspendedAt: new Date(),
                    suspendedReason: reason,
                },
            });
        });
        logger_1.AuditLogger.audit("merchant.suspended", {
            actor: adminId,
            actorType: "ADMIN",
            merchantId,
            metadata: { reason },
        });
        logger_1.SecurityLogger.suspiciousActivity("Merchant suspended by admin", {
            merchantId,
            reason,
            adminId,
        });
        await domain_events_1.DomainEvents.emit("merchant.suspended", {
            merchantId,
            userId: result.userId,
            reason: `Merchant suspended: ${reason}`,
        });
        return { success: true, message: "Merchant suspended" };
    }
    async unsuspendMerchant(merchantId, adminId) {
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { userId: true },
            });
            if (!merchant)
                return null;
            return merchant;
        });
        if (!result)
            throw new Error("Merchant not found");
        await this.shardRouter.executeScoped(result.userId, async (db) => {
            await db.merchant.update({
                where: { id: merchantId },
                data: {
                    isSuspended: false,
                    suspendedAt: null,
                    suspendedReason: null,
                },
            });
        });
        logger_1.AuditLogger.audit("merchant.unsuspended", {
            actor: adminId,
            actorType: "ADMIN",
            merchantId,
        });
        return { success: true, message: "Merchant reactivated" };
    }
    async deactivateMerchantOwner(merchantId, reason, adminId) {
        // find merchant → get owner (global user)
        const merchantResult = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { userId: true },
            });
            return merchant;
        });
        if (!merchantResult)
            throw new Error("Merchant not found");
        const userId = merchantResult.userId;
        // deactivate the USER (auth-level)
        await this.shardRouter.executeGlobal(async (db) => {
            await db.globalUser.update({
                where: { id: userId },
                data: {
                    isActive: false,
                },
            });
            // kill all active sessions (merchant + admin if any)
            await db.session.deleteMany({
                where: { userId },
            });
            await db.adminSession.deleteMany({
                where: { userId },
            });
        });
        await domain_events_1.DomainEvents.emit("merchant.owner.deactivated", {
            merchantId,
            userId: merchantResult.userId,
            reason: `Merchant Owner deactivated: ${reason}`,
        });
        logger_1.AuditLogger.audit("user.deactivated_by_admin", {
            actor: adminId,
            actorType: "ADMIN",
            targetUserId: userId,
            merchantId,
            metadata: { reason },
        });
        logger_1.SecurityLogger.suspiciousActivity("User deactivated by admin", {
            userId,
            merchantId,
            reason,
            adminId,
        });
        return {
            success: true,
            message: "Merchant owner account deactivated",
        };
    }
    async reactivateMerchantOwner(merchantId, adminId) {
        const merchantResult = await this.shardRouter.executeGlobal(async (db) => {
            return db.merchant.findUnique({
                where: { id: merchantId },
                select: { userId: true },
            });
        });
        if (!merchantResult)
            throw new Error("Merchant not found");
        await this.shardRouter.executeGlobal(async (db) => {
            await db.globalUser.update({
                where: { id: merchantResult.userId },
                data: {
                    isActive: true,
                },
            });
        });
        logger_1.AuditLogger.audit("user.reactivated_by_admin", {
            actor: adminId,
            actorType: "ADMIN",
            targetUserId: merchantResult.userId,
            merchantId,
        });
        return {
            success: true,
            message: "Merchant owner account reactivated",
        };
    }
    async flagMerchantHighRisk(merchantId, adminId, reason, holdPayouts = true) {
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { userId: true, tier: true },
            });
            if (!merchant)
                return null;
            return merchant;
        });
        if (!result)
            throw new Error("Merchant not found");
        if (result.tier === prisma_1.MerchantTier.RESTRICTED)
            throw new Error("Merchant is already flagged as high risk");
        const now = new Date();
        await this.shardRouter.executeScoped(result.userId, async (db) => {
            await db.merchant.update({
                where: { id: merchantId },
                data: {
                    previousTier: result.tier, // remember what to restore on unflag
                    tier: prisma_1.MerchantTier.RESTRICTED,
                    flaggedReason: reason,
                    flaggedBy: adminId,
                    flaggedAt: now,
                    ...(holdPayouts && {
                        payoutsHeld: true,
                        payoutsHeldAt: now,
                        payoutsHeldBy: adminId,
                        payoutsHeldReason: `Held due to high-risk flag: ${reason}`,
                    }),
                },
            });
        });
        logger_1.AuditLogger.audit("merchant.flagged_high_risk", {
            actor: adminId,
            actorType: "ADMIN",
            merchantId,
            metadata: { reason, holdPayouts },
        });
        await domain_events_1.DomainEvents.emit("merchant.updated", {
            merchantId,
            userId: result.userId,
        });
        return {
            success: true,
            message: holdPayouts
                ? "Merchant flagged as high risk. Payouts held pending review."
                : "Merchant flagged as high risk.",
        };
    }
    async unflagMerchantHighRisk(merchantId, adminId, reason, releasePayouts = true) {
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { userId: true, tier: true, previousTier: true },
            });
            return merchant;
        });
        if (!result)
            throw new Error("Merchant not found");
        if (result.tier !== prisma_1.MerchantTier.RESTRICTED) {
            throw new Error("Merchant is not currently flagged as high risk");
        }
        // fall back to NEW if previousTier was never set (e.g. legacy rows
        // flagged before this field existed)
        const restoredTier = result.previousTier ?? prisma_1.MerchantTier.NEW;
        await this.shardRouter.executeScoped(result.userId, async (db) => {
            await db.merchant.update({
                where: { id: merchantId },
                data: {
                    tier: restoredTier,
                    previousTier: null,
                    flaggedReason: null,
                    flaggedBy: null,
                    flaggedAt: null,
                    ...(releasePayouts && {
                        payoutsHeld: false,
                        payoutsHeldAt: null,
                        payoutsHeldBy: null,
                        payoutsHeldReason: null,
                    }),
                },
            });
        });
        logger_1.AuditLogger.audit("merchant.unflagged_high_risk", {
            actor: adminId,
            actorType: "ADMIN",
            merchantId,
            metadata: { reason, restoredTier, releasePayouts },
        });
        await domain_events_1.DomainEvents.emit("merchant.updated", {
            merchantId,
            userId: result.userId,
        });
        return {
            success: true,
            message: `Merchant unflagged. Tier restored to ${restoredTier}.`,
        };
    }
    async setMerchantPayoutHold(merchantId, adminId, held, reason) {
        const result = await this.shardRouter.executeGlobal((db) => db.merchant.findUnique({
            where: { id: merchantId },
            select: { userId: true },
        }));
        if (!result)
            throw new Error("Merchant not found");
        const now = new Date();
        await this.shardRouter.executeScoped(result.userId, (db) => db.merchant.update({
            where: { id: merchantId },
            data: held
                ? {
                    payoutsHeld: true,
                    payoutsHeldAt: now,
                    payoutsHeldBy: adminId,
                    payoutsHeldReason: reason ?? "Manual hold",
                }
                : {
                    payoutsHeld: false,
                    payoutsHeldAt: null,
                    payoutsHeldBy: null,
                    payoutsHeldReason: null,
                },
        }));
        logger_1.AuditLogger.audit(held ? "merchant.payouts.held" : "merchant.payouts.released", {
            actor: adminId,
            actorType: "ADMIN",
            merchantId,
            metadata: { reason },
        });
        return { success: true, payoutsHeld: held };
    }
    // ==================== COMPLIANCE ====================
    async getComplianceOverview() {
        return this.shardRouter.executeGlobal(async (db) => {
            const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
            const [totalMerchants, restrictedMerchants, suspendedMerchants, payoutsHeldCount, recentlyFlagged, merchantsWithOpenDisputes, merchantsWithChargebacks,] = await Promise.all([
                db.merchant.count(),
                db.merchant.count({
                    where: {
                        tier: prisma_1.MerchantTier.RESTRICTED,
                    },
                }),
                db.merchant.count({
                    where: {
                        isSuspended: true,
                    },
                }),
                db.merchant.count({
                    where: {
                        payoutsHeld: true,
                    },
                }),
                db.merchant.count({
                    where: {
                        flaggedAt: {
                            gte: sevenDaysAgo,
                        },
                    },
                }),
                db.dispute.groupBy({
                    by: ["merchantId"],
                    where: {
                        createdAt: {
                            gte: thirtyDaysAgo,
                        },
                        status: prisma_1.DisputeStatus.OPEN,
                    },
                }),
                db.dispute.groupBy({
                    by: ["merchantId"],
                    where: {
                        createdAt: {
                            gte: thirtyDaysAgo,
                        },
                        status: prisma_1.DisputeStatus.CUSTOMER_WON,
                    },
                }),
            ]);
            return {
                totalMerchants,
                restrictedMerchants,
                suspendedMerchants,
                payoutsHeldCount,
                recentlyFlagged,
                merchantsWithOpenDisputes: merchantsWithOpenDisputes.length,
                merchantsWithChargebacks: merchantsWithChargebacks.length,
            };
        });
    }
    async getRestrictedMerchants(filters) {
        const limit = filters.limit ?? 50;
        const offset = filters.offset ?? 0;
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        return this.shardRouter.executeGlobal(async (db) => {
            const [merchants, total] = await Promise.all([
                db.merchant.findMany({
                    where: {
                        tier: prisma_1.MerchantTier.RESTRICTED,
                    },
                    select: {
                        id: true,
                        businessName: true,
                        businessCountry: true,
                        flaggedReason: true,
                        flaggedBy: true,
                        flaggedAt: true,
                        payoutsHeld: true,
                    },
                    orderBy: {
                        flaggedAt: "desc",
                    },
                    take: limit,
                    skip: offset,
                }),
                db.merchant.count({
                    where: {
                        tier: prisma_1.MerchantTier.RESTRICTED,
                    },
                }),
            ]);
            const enriched = await Promise.all(merchants.map(async (merchant) => {
                const [todayTransactions, successfulTransactions, totalDisputes, openDisputes, merchantWon, customerWon,] = await Promise.all([
                    db.transaction.aggregate({
                        where: {
                            merchantId: merchant.id,
                            createdAt: {
                                gte: todayStart,
                            },
                        },
                        _count: true,
                        _sum: {
                            amount: true,
                        },
                    }),
                    db.transaction.count({
                        where: {
                            merchantId: merchant.id,
                            status: prisma_1.TransactionStatus.SUCCEEDED,
                        },
                    }),
                    db.dispute.count({
                        where: {
                            merchantId: merchant.id,
                        },
                    }),
                    db.dispute.count({
                        where: {
                            merchantId: merchant.id,
                            status: prisma_1.DisputeStatus.OPEN,
                        },
                    }),
                    db.dispute.count({
                        where: {
                            merchantId: merchant.id,
                            status: prisma_1.DisputeStatus.MERCHANT_WON,
                        },
                    }),
                    db.dispute.count({
                        where: {
                            merchantId: merchant.id,
                            status: prisma_1.DisputeStatus.CUSTOMER_WON,
                        },
                    }),
                ]);
                return {
                    merchantId: merchant.id,
                    businessName: merchant.businessName,
                    businessCountry: merchant.businessCountry,
                    flaggedReason: merchant.flaggedReason,
                    flaggedBy: merchant.flaggedBy,
                    flaggedAt: merchant.flaggedAt,
                    payoutsHeld: merchant.payoutsHeld,
                    transactionsToday: todayTransactions._count,
                    volumeToday: Number(todayTransactions._sum.amount ?? 0),
                    successfulTransactions,
                    totalDisputes,
                    openDisputes,
                    merchantWonDisputes: merchantWon,
                    customerWonDisputes: customerWon,
                    disputeRate: successfulTransactions > 0
                        ? totalDisputes / successfulTransactions
                        : 0,
                    chargebackRate: successfulTransactions > 0
                        ? customerWon / successfulTransactions
                        : 0,
                };
            }));
            return {
                merchants: enriched,
                total,
                limit,
                offset,
            };
        });
    }
    // ==================== KYC REVIEW ====================
    async approveKYC(merchantId, adminId, limitedLive, reviewNotes) {
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { id: true, userId: true, kycStatus: true },
            });
            return merchant;
        });
        if (!result)
            throw new Error("Merchant not found");
        if (result.kycStatus !== "PENDING") {
            throw new Error(`Cannot approve KYC in status ${result.kycStatus}`);
        }
        return this.shardRouter.executeScoped(result.userId, async (db) => {
            const merchant = await db.merchant.update({
                where: { id: merchantId },
                data: {
                    kycStatus: "APPROVED",
                    isVerified: true,
                    limitedLive,
                    verifiedAt: new Date(),
                },
            });
            const latestSubmission = await db.kYCSubmission.findFirst({
                where: { merchantId },
                orderBy: { submittedAt: "desc" },
            });
            if (latestSubmission) {
                await db.kYCSubmission.update({
                    where: { id: latestSubmission.id },
                    data: {
                        status: "APPROVED",
                        reviewedBy: adminId,
                        reviewedAt: new Date(),
                        reviewNotes: reviewNotes ?? null,
                    },
                });
            }
            await domain_events_1.DomainEvents.emit("merchant.kyc.approved", {
                merchantId: merchant.id,
                userId: merchant.userId,
                limitedLive,
            });
            logger_1.AuditLogger.audit("kyc.approved", {
                actor: adminId,
                actorType: "ADMIN",
                merchantId,
                metadata: { limitedLive, reviewNotes },
            });
            return {
                success: true,
                message: limitedLive
                    ? "KYC approved. Merchant in LIMITED live mode."
                    : "KYC approved. Merchant in LIVE mode.",
                mode: limitedLive ? "LIMITED" : "LIVE",
            };
        });
    }
    async rejectKYC(merchantId, adminId, reason) {
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { id: true, userId: true, kycStatus: true },
            });
            return merchant;
        });
        if (!result)
            throw new Error("Merchant not found");
        if (result.kycStatus !== "PENDING") {
            throw new Error(`Cannot reject KYC in status ${result.kycStatus}`);
        }
        return this.shardRouter.executeScoped(result.userId, async (db) => {
            await db.merchant.update({
                where: { id: merchantId },
                data: { kycStatus: "REJECTED" },
            });
            const latestSubmission = await db.kYCSubmission.findFirst({
                where: { merchantId },
                orderBy: { submittedAt: "desc" },
            });
            if (latestSubmission) {
                await db.kYCSubmission.update({
                    where: { id: latestSubmission.id },
                    data: {
                        status: "REJECTED",
                        reviewedBy: adminId,
                        reviewedAt: new Date(),
                        reviewNotes: reason,
                    },
                });
            }
            logger_1.AuditLogger.audit("kyc.rejected", {
                actor: adminId,
                actorType: "ADMIN",
                merchantId,
                metadata: { reason },
            });
            return { success: true, message: "KYC rejected" };
        });
    }
    async revokeKYC(merchantId, adminId, reason) {
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { id: true, userId: true, kycStatus: true },
            });
            return merchant;
        });
        if (!result)
            throw new Error("Merchant not found");
        if (result.kycStatus !== "APPROVED") {
            throw new Error(`Cannot revoke KYC — merchant is ${result.kycStatus}, not APPROVED`);
        }
        return this.shardRouter.executeScoped(result.userId, async (db) => {
            const merchant = await db.merchant.update({
                where: { id: merchantId },
                data: {
                    kycStatus: "REVOKED",
                    isVerified: false,
                    limitedLive: false,
                },
            });
            const latestSubmission = await db.kYCSubmission.findFirst({
                where: { merchantId },
                orderBy: { submittedAt: "desc" },
            });
            if (latestSubmission) {
                await db.kYCSubmission.update({
                    where: { id: latestSubmission.id },
                    data: {
                        status: "REJECTED",
                        reviewedBy: adminId,
                        reviewedAt: new Date(),
                        reviewNotes: `Revoked post-approval: ${reason}`,
                    },
                });
            }
            await domain_events_1.DomainEvents.emit("merchant.kyc.revoked", {
                merchantId: merchant.id,
                userId: merchant.userId,
                reason: `KYC revoked: ${reason}`,
            });
            logger_1.AuditLogger.audit("kyc.revoked", {
                actor: adminId,
                actorType: "ADMIN",
                merchantId,
                metadata: { reason },
            });
            logger_1.SecurityLogger.suspiciousActivity("Merchant KYC revoked by admin", {
                merchantId,
                reason,
                adminId,
            });
            return { success: true, message: "KYC revoked. Live access disabled." };
        });
    }
    // ==================== KYC QUEUE ====================
    async getKYCQueue(filters) {
        const limit = filters.limit || 50;
        const offset = filters.offset || 0;
        return this.shardRouter.executeGlobal(async (db) => {
            const [merchants, total] = await Promise.all([
                db.merchant.findMany({
                    where: { kycStatus: "PENDING" },
                    select: {
                        id: true,
                        businessName: true,
                        businessCountry: true,
                        createdAt: true,
                        kycSubmissions: {
                            orderBy: { submittedAt: "desc" },
                            take: 1,
                            select: { id: true, submittedAt: true },
                        },
                    },
                    take: limit,
                    skip: offset,
                    orderBy: { createdAt: "asc" }, // oldest pending first — FIFO review queue
                }),
                db.merchant.count({ where: { kycStatus: "PENDING" } }),
            ]);
            return {
                requests: merchants.map((m) => ({
                    merchantId: m.id,
                    businessName: m.businessName,
                    businessCountry: m.businessCountry,
                    submissionId: m.kycSubmissions[0]?.id ?? null,
                    submittedAt: m.kycSubmissions[0]?.submittedAt ?? m.createdAt,
                })),
                total,
                limit,
                offset,
            };
        });
    }
    async getKYCSubmissionDetails(merchantId) {
        const merchant = await this.shardRouter.executeGlobal((db) => db.merchant.findUnique({
            where: { id: merchantId },
            select: {
                id: true,
                businessName: true,
                businessCountry: true,
                kycStatus: true,
                kycSubmissions: { orderBy: { submittedAt: "desc" }, take: 1 },
            },
        }));
        if (!merchant)
            throw new Error("Merchant not found");
        const submission = merchant.kycSubmissions[0];
        if (!submission)
            throw new Error("No KYC submission found for this merchant");
        return {
            merchantId: merchant.id,
            businessName: merchant.businessName,
            businessCountry: merchant.businessCountry,
            kycStatus: merchant.kycStatus,
            submission: {
                id: submission.id,
                businessRegistrationNumber: submission.businessRegistrationNumber,
                businessType: submission.businessType,
                businessAddress: this.safeParse(submission.businessAddress),
                ownerFirstName: submission.ownerFirstName,
                ownerLastName: submission.ownerLastName,
                ownerEmail: submission.ownerEmail,
                ownerPhone: submission.ownerPhone,
                ownerDateOfBirth: submission.ownerDateOfBirth,
                ownerIdNumber: submission.ownerIdNumber, // consider masking — see note below
                documents: this.safeParse(submission.documents),
                bankAccount: this.maskBankAccount(submission.bankAccount),
                website: submission.website,
                monthlyVolume: submission.monthlyVolume,
                averageTransactionSize: submission.averageTransactionSize,
                businessDescription: submission.businessDescription,
                status: submission.status,
                submittedAt: submission.submittedAt,
                reviewedAt: submission.reviewedAt,
                reviewedBy: submission.reviewedBy,
                reviewNotes: submission.reviewNotes,
            },
        };
    }
    // ==================== TRANSACTION OVERSIGHT ====================
    async searchTransactions(filters) {
        const limit = filters.limit || 50;
        const offset = filters.offset || 0;
        return this.shardRouter.executeGlobal(async (db) => {
            const where = {};
            if (filters.merchantId)
                where.merchantId = filters.merchantId;
            if (filters.status)
                where.status = filters.status;
            if (filters.environment === "LIVE" || filters.environment === "TEST") {
                where.environment = filters.environment;
            }
            if (filters.environment === "ALL") {
                // intentionally no environment filter
            }
            if (filters.riskScore) {
                where.riskScore = {};
                if (filters.riskScore.min !== undefined) {
                    where.riskScore.gte = filters.riskScore.min;
                    if (filters.riskScore.max !== undefined)
                        where.riskScore.lte = filters.riskScore.max;
                }
            }
            if (filters.amount) {
                where.amount = {};
                if (filters.amount.min !== undefined)
                    where.amount.gte = filters.amount.min;
                if (filters.amount.max !== undefined)
                    where.amount.lte = filters.amount.max;
            }
            if (filters.decision === "blocked")
                where.riskLevel = prisma_1.RiskLevel.BLOCKED;
            else if (filters.decision === "review")
                where.riskLevel = prisma_1.RiskLevel.HIGH;
            if (filters.startDate || filters.endDate) {
                where.createdAt = {};
                if (filters.startDate)
                    where.createdAt.gte = filters.startDate;
                if (filters.endDate)
                    where.createdAt.lte = filters.endDate;
            }
            const transactions = await db.transaction.findMany({
                where,
                include: {
                    merchant: {
                        select: {
                            id: true,
                            businessName: true,
                        },
                    },
                },
                take: limit,
                skip: offset,
                orderBy: { createdAt: "desc" },
            });
            const transformed = transactions.map((tx) => {
                const metadata = tx.metadata || {};
                const riskSignals = metadata.riskSignals || [];
                const riskSummary = metadata.riskSummary || {
                    total_signals: 0,
                    critical_signals: 0,
                    high_signals: 0,
                };
                return {
                    id: tx.id,
                    paymentIntentId: tx.paymentIntentId,
                    merchantId: tx.merchantId,
                    merchantName: tx.merchant?.businessName,
                    amount: Number(tx.amount),
                    currency: tx.currency,
                    status: tx.status,
                    environment: tx.environment,
                    paymentMethod: tx.paymentMethod,
                    riskScore: tx.riskScore,
                    riskLevel: tx.riskLevel,
                    createdAt: tx.createdAt,
                    riskAnalysis: {
                        signals: riskSignals,
                        summary: riskSummary,
                    },
                };
            });
            const total = await db.transaction.count({ where });
            return { transactions: transformed, total, limit, offset };
        });
    }
    async getTransactionDetails(transactionId) {
        const transaction = await this.shardRouter.executeGlobal(async (db) => {
            return db.transaction.findUnique({
                where: { id: transactionId },
                include: {
                    merchant: {
                        select: {
                            id: true,
                            businessName: true,
                            userId: true,
                        },
                    },
                    webhooks: {
                        orderBy: { createdAt: "desc" },
                    },
                    refunds: true,
                    dispute: true,
                },
            });
        });
        if (!transaction)
            throw new Error("Transaction not found");
        const metadata = transaction.metadata || {};
        const riskSignals = metadata.riskSignals || [];
        const riskSummary = metadata.riskSummary || {
            total_signals: 0,
            critical_signals: 0,
            high_signals: 0,
        };
        return {
            id: transaction.id,
            paymentIntentId: transaction.paymentIntentId,
            merchantId: transaction.merchantId,
            merchantName: transaction.merchant.businessName,
            amount: Number(transaction.amount),
            fee: Number(transaction.fee),
            netAmount: Number(transaction.netAmount),
            currency: transaction.currency,
            status: transaction.status,
            environment: transaction.environment,
            paymentMethod: transaction.paymentMethod,
            cardLast4: transaction.cardLast4,
            cardBrand: transaction.cardBrand,
            riskScore: transaction.riskScore,
            riskLevel: transaction.riskLevel,
            riskAnalysis: {
                score: transaction.riskScore ?? 0,
                level: transaction.riskLevel ?? "LOW",
                signals: riskSignals,
                summary: riskSummary,
            },
            failureReason: transaction.failureReason,
            failureCode: transaction.failureCode,
            ipAddress: transaction.ipAddress,
            userAgent: transaction.userAgent,
            metadata: transaction.metadata,
            webhooks: transaction.webhooks.map((w) => ({
                id: w.id,
                event: w.event,
                status: w.status,
                attempts: w.attempts,
                lastAttemptAt: w.lastAttemptAt,
                succeededAt: w.succeededAt,
                errorMessage: w.errorMessage,
            })),
            refunds: transaction.refunds,
            dispute: transaction.dispute,
            createdAt: transaction.createdAt,
            processedAt: transaction.processedAt,
        };
    }
    async addTransactionNote(transactionId, note, adminId) {
        const tx = await this.shardRouter.executeGlobal((db) => db.transaction.findUnique({
            where: { id: transactionId },
            select: { merchantId: true, metadata: true },
        }));
        if (!tx)
            throw new Error("Transaction not found");
        const metadata = tx.metadata || {};
        const notes = [...(metadata.adminNotes || [])].slice(-9);
        notes.push({ note, adminId, timestamp: new Date().toISOString() });
        await this.shardRouter.executeScoped(tx.merchantId, (db) => db.transaction.update({
            where: { id: transactionId },
            data: {
                metadata: { ...metadata, adminNotes: notes },
            },
        }));
        logger_1.AuditLogger.audit("transaction.note.added", {
            actor: adminId,
            actorType: "ADMIN",
            resource: "transaction",
            resourceId: transactionId,
        });
        return { success: true };
    }
    async markTransactionFraud(transactionId, isFraud, adminId) {
        const tx = await this.shardRouter.executeGlobal((db) => db.transaction.findUnique({
            where: { id: transactionId },
        }));
        if (!tx)
            throw new Error("Transaction not found");
        await this.shardRouter.executeScoped(tx.merchantId, (db) => db.transaction.update({
            where: { id: transactionId },
            data: {
                isFraud,
                riskLevel: isFraud ? prisma_1.RiskLevel.BLOCKED : prisma_1.RiskLevel.LOW,
                fraudLabeledAt: new Date(),
                fraudLabeledBy: adminId,
            },
        }));
        logger_1.AuditLogger.audit("transaction.fraud.updated", {
            actor: adminId,
            actorType: "ADMIN",
            resource: "transaction",
            resourceId: transactionId,
            metadata: { isFraud },
        });
        return { success: true };
    }
    // ==================== RISK ENGINE CONTROL ====================
    async getRiskEngineConfig() {
        // Try Redis cache first
        const cached = await this.tryRedisGet("risk:engine:config");
        if (cached) {
            return JSON.parse(cached);
        }
        // Fallback to database
        const dbConfig = await global_prisma_1.GlobalPrisma.riskEngineConfig.findFirst({
            orderBy: { updatedAt: "desc" },
        });
        if (dbConfig) {
            const config = {
                enabled: dbConfig.enabled,
                mode: dbConfig.mode,
                thresholds: dbConfig.thresholds,
                signals: dbConfig.signals,
            };
            // Cache for next time
            await this.tryRedisSet("risk:engine:config", JSON.stringify(config), 300);
            return config;
        }
        // Default config if nothing exists
        const defaultConfig = {
            enabled: true,
            mode: "heuristic",
            thresholds: {
                low: 30,
                medium: 60,
                high: 80,
                block: 90,
            },
            signals: {
                vpn: true,
                deviceMismatch: true,
                velocity: true,
                amountSpike: true,
                locationMismatch: true,
            },
        };
        // Create in database
        await global_prisma_1.GlobalPrisma.riskEngineConfig.create({
            data: {
                enabled: defaultConfig.enabled,
                mode: defaultConfig.mode,
                thresholds: defaultConfig.thresholds,
                signals: defaultConfig.signals,
            },
        });
        return defaultConfig;
    }
    async updateRiskEngineConfig(config, adminId) {
        const current = await this.getRiskEngineConfig();
        const updated = { ...current, ...config };
        // Update database (source of truth)
        await global_prisma_1.GlobalPrisma.riskEngineConfig.create({
            data: {
                enabled: updated.enabled,
                mode: updated.mode,
                thresholds: updated.thresholds,
                signals: updated.signals,
                updatedBy: adminId,
            },
        });
        // Update cache
        await this.tryRedisSet("risk:engine:config", JSON.stringify(updated), 300);
        logger_1.AuditLogger.audit("risk_engine.config.updated", {
            actor: adminId,
            actorType: "ADMIN",
            metadata: { config: updated },
        });
        return updated;
    }
    async getRiskDistribution(days = 30) {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);
        return this.shardRouter.executeGlobal(async (db) => {
            const [low, medium, high, blocked] = await Promise.all([
                db.transaction.count({
                    where: {
                        riskLevel: prisma_1.RiskLevel.LOW,
                        createdAt: { gte: startDate },
                    },
                }),
                db.transaction.count({
                    where: {
                        riskLevel: prisma_1.RiskLevel.MEDIUM,
                        createdAt: { gte: startDate },
                    },
                }),
                db.transaction.count({
                    where: {
                        riskLevel: prisma_1.RiskLevel.HIGH,
                        createdAt: { gte: startDate },
                    },
                }),
                db.transaction.count({
                    where: {
                        riskLevel: prisma_1.RiskLevel.BLOCKED,
                        createdAt: { gte: startDate },
                    },
                }),
            ]);
            return { low, medium, high, blocked };
        });
    }
    async getTopRiskSignals(days = 7) {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);
        // This would require aggregating from RiskScore.signals JSON field
        // Simplified version - return mock data structure
        return [
            { signal: "high_velocity_hour", count: 145, avgScore: 85 },
            { signal: "vpn_proxy", count: 98, avgScore: 80 },
            { signal: "amount_spike_extreme", count: 67, avgScore: 85 },
            { signal: "new_device_for_actor", count: 234, avgScore: 50 },
            { signal: "elevated_risk_country", count: 43, avgScore: 50 },
        ];
    }
    // ==================== WEBHOOK MONITORING ====================
    async getWebhookStats(merchantId) {
        return this.shardRouter.executeGlobal(async (db) => {
            const where = merchantId ? { merchantId } : {};
            const [total, pending, succeeded, failed] = await Promise.all([
                db.webhook.count({ where }),
                db.webhook.count({
                    where: { ...where, status: prisma_1.WebhookStatus.PENDING },
                }),
                db.webhook.count({
                    where: { ...where, status: prisma_1.WebhookStatus.SUCCEEDED },
                }),
                db.webhook.count({ where: { ...where, status: prisma_1.WebhookStatus.FAILED } }),
            ]);
            return { total, pending, succeeded, failed };
        });
    }
    async retryWebhook(webhookId, adminId) {
        const webhook = await this.shardRouter.executeGlobal((db) => db.webhook.findUnique({
            where: { id: webhookId },
        }));
        if (!webhook)
            throw new Error("Webhook not found");
        if (webhook.attempts >= 5)
            throw new Error("Retry limit reached");
        await this.shardRouter.executeScoped(webhook.merchantId, (db) => db.webhook.update({
            where: { id: webhookId },
            data: {
                status: prisma_1.WebhookStatus.RETRYING,
                nextRetryAt: new Date(),
            },
        }));
        logger_1.AuditLogger.audit("webhook.retry.admin", {
            actor: adminId,
            actorType: "ADMIN",
            resource: "webhook",
            resourceId: webhookId,
        });
        return { success: true, webhookId };
    }
    async pauseMerchantWebhooks(merchantId, adminId) {
        // Store pause state in database
        await this.shardRouter.executeScoped(merchantId, (db) => db.merchant.update({
            where: { id: merchantId },
            data: {
                webhooksPaused: true,
                webhooksPausedAt: new Date(),
                webhooksPausedBy: adminId,
            },
        }));
        // Also set in Redis for quick checks (optional)
        await this.tryRedisSet(`webhook:paused:${merchantId}`, "true", 86400);
        await this.cancelPendingWebhooks(merchantId);
        logger_1.AuditLogger.audit("merchant.webhooks.paused", {
            actor: adminId,
            actorType: "ADMIN",
            merchantId,
        });
        return { success: true };
    }
    async cancelPendingWebhooks(merchantId) {
        await this.shardRouter.executeScoped(merchantId, (db) => db.webhook.updateMany({
            where: {
                merchantId,
                status: prisma_1.WebhookStatus.PENDING,
            },
            data: {
                status: prisma_1.WebhookStatus.CANCELLED,
                errorMessage: "Paused by admin",
            },
        }));
    }
    async activateGlobalKillSwitch(reason, activatedBy) {
        await global_prisma_1.GlobalPrisma.adminEmergencyControl.updateMany({
            data: {
                globalDisabled: true,
                reason,
                activatedBy,
                activatedAt: new Date(),
            },
        });
        await this.redis.set("admin:emergency:global", "true");
        logger_1.Logger.warn("GLOBAL ADMIN KILL SWITCH ACTIVATED", {
            reason,
            activatedBy,
        });
    }
    async deactivateGlobalKillSwitch(activatedBy) {
        await global_prisma_1.GlobalPrisma.adminEmergencyControl.updateMany({
            data: {
                globalDisabled: false,
                reason: null,
                activatedBy,
                activatedAt: null,
            },
        });
        await this.redis.set("admin:emergency:global", "false");
    }
    // ==================== AUDIT LOGS ====================
    async getAuditLogs(filters) {
        const limit = filters.limit || 50;
        const offset = filters.offset || 0;
        return this.shardRouter.executeGlobal(async (db) => {
            const where = {};
            if (filters.merchantId)
                where.merchantId = filters.merchantId;
            if (filters.userId)
                where.userId = filters.userId;
            if (filters.action)
                where.action = filters.action;
            if (filters.startDate || filters.endDate) {
                where.createdAt = {};
                if (filters.startDate)
                    where.createdAt.gte = filters.startDate;
                if (filters.endDate)
                    where.createdAt.lte = filters.endDate;
            }
            const [logs, total] = await Promise.all([
                db.auditLog.findMany({
                    where,
                    take: limit,
                    skip: offset,
                    orderBy: { createdAt: "desc" },
                }),
                db.auditLog.count({ where }),
            ]);
            return { logs, total, limit, offset };
        });
    }
    // ==================== REDIS HELPERS (NON-CRITICAL) ====================
    async tryRedisSet(key, value, ttl) {
        try {
            if (this.redis.isConnected()) {
                await this.redis.set(key, value, ttl);
            }
        }
        catch (err) {
            // Redis failure is not critical - just log
            logger_1.Logger.warn("Redis SET failed (non-critical)", { key });
        }
    }
    async tryRedisGet(key) {
        try {
            if (this.redis.isConnected()) {
                return await this.redis.get(key);
            }
        }
        catch (err) {
            // Silently fail and use database fallback
        }
        return null;
    }
    safeParse(raw) {
        try {
            return JSON.parse(raw);
        }
        catch {
            return null;
        }
    }
    maskBankAccount(raw) {
        const parsed = this.safeParse(raw);
        if (!parsed)
            return null;
        return {
            accountHolderName: parsed.accountHolderName,
            bankName: parsed.bankName,
            accountNumberMasked: parsed.accountNumber
                ? `****${String(parsed.accountNumber).slice(-4)}`
                : undefined,
        };
    }
}
exports.AdminService = AdminService;
