// backend/services/admin/src/service/admin.service.ts
import {
  MerchantTier,
  TransactionStatus,
  RiskLevel,
  WebhookStatus,
  DisputeStatus,
} from "@shared/generated/prisma";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import { AuditLogger, Logger, SecurityLogger } from "@shared/logger/logger";
import { GlobalPrisma } from "@shared/database/global-prisma";
import {
  MerchantSearchFilters,
  RiskEngineConfig,
  SystemHealthMetrics,
  TransactionFilters,
  WhereSearchTransaction,
} from "../types/admin.types";
import { EnvironmentResolver } from "@shared/domain/environment/environment.resolver";
import { DomainEvents } from "@shared/domain/events/domain.events";
export class AdminService {
  constructor(
    private shardRouter: ShardRouter,
    private redis: RedisClient,
  ) {
    // Initialize default flags on service start
    this.initializeDefaultFlags().catch((err) => {
      Logger.error("Failed to initialize default system flags", err);
    });
  }

  private async initializeDefaultFlags(): Promise<void> {
    const defaultFlags = [
      { key: "system:maintenance_mode", value: "false" },
      { key: "system:payments_enabled", value: "true" },
      { key: "system:risk_engine_enabled", value: "true" },
      { key: "system:webhooks_enabled", value: "true" },
    ];

    try {
      for (const flag of defaultFlags) {
        // Check if exists in database
        const existing = await GlobalPrisma.systemSetting.findUnique({
          where: { key: flag.key },
        });

        if (!existing) {
          // Create in database
          await GlobalPrisma.systemSetting.create({
            data: {
              key: flag.key,
              value: flag.value,
            },
          });

          // Set in Redis cache
          await this.tryRedisSet(flag.key, flag.value);

          Logger.info(`Initialized default flag: ${flag.key} = ${flag.value}`);
        } else {
          // Sync to Redis cache
          await this.tryRedisSet(flag.key, existing.value);
        }
      }

      Logger.info("System flags initialized and synced to cache");
    } catch (error: any) {
      Logger.error("Error initializing system flags", {
        error: error.message,
      });
      throw error;
    }
  }

  // ==================== SYSTEM FLAG MANAGEMENT (DB-BACKED) ====================
  private async getSystemFlag(
    key: string,
    defaultValue = true,
  ): Promise<boolean> {
    // Try Redis first for performance
    try {
      if (this.redis.isConnected()) {
        const value = await this.redis.get(key);
        if (value !== null) return value === "true";
      }
    } catch (err) {
      // Silently fail to database
    }

    // Fallback to database
    const setting = await GlobalPrisma.systemSetting.findUnique({
      where: { key },
    });

    if (!setting) {
      // Create default setting
      await GlobalPrisma.systemSetting.create({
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

  private async setSystemFlag(key: string, value: boolean): Promise<void> {
    // Update database (source of truth)
    await GlobalPrisma.systemSetting.upsert({
      where: { key },
      update: { value: value.toString(), updatedAt: new Date() },
      create: { key, value: value.toString() },
    });

    // Update cache (optional)
    await this.tryRedisSet(key, value.toString());
  }

  async getSystemHealth(): Promise<SystemHealthMetrics> {
    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const metrics = await this.shardRouter.executeGlobal(async (db) => {
      const [
        todayTxns,
        last7dTxns,
        last30dTxns,
        todaySuccess,
        last24hSuccess,
        last24hTotal,
        highRiskTxns,
        blockedFraud,
      ] = await Promise.all([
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
            status: TransactionStatus.SUCCEEDED,
          },
        }),
        db.transaction.count({
          where: {
            createdAt: { gte: last24h },
            status: TransactionStatus.SUCCEEDED,
          },
        }),
        db.transaction.count({
          where: { createdAt: { gte: last24h } },
        }),
        db.transaction.count({
          where: {
            riskLevel: { in: [RiskLevel.HIGH, RiskLevel.BLOCKED] },
            createdAt: { gte: last24h },
          },
        }),
        db.transaction.aggregate({
          where: {
            riskLevel: RiskLevel.BLOCKED,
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
    const [
      maintenanceMode,
      paymentsEnabled,
      riskEngineEnabled,
      webhooksEnabled,
    ] = await Promise.all([
      this.getSystemFlag("system:maintenance_mode", false),
      this.getSystemFlag("system:payments_enabled", true),
      this.getSystemFlag("system:risk_engine_enabled", true),
      this.getSystemFlag("system:webhooks_enabled", true),
    ]);

    const dbHealth = await this.checkDatabaseHealth();
    const queueHealth = await this.checkQueueHealth();
    const apiMetrics = await this.getApiMetrics();

    if (!metrics) throw new Error("No metrics found");

    const overallSuccess =
      metrics.last30dTxns > 0
        ? (metrics.todaySuccess / metrics.last30dTxns) * 100
        : 0;

    const last24hRate =
      metrics.last24hTotal > 0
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

  private async checkDatabaseHealth() {
    try {
      const start = Date.now();
      const shards = this.shardRouter.getShardCount();

      for (let i = 0; i < shards; i++) {
        const client = this.shardRouter.getShardClient(i);
        if (client) {
          await client.$queryRaw`SELECT 1`;
        }
      }

      await GlobalPrisma.$queryRaw`SELECT 1`;

      return {
        status: "healthy",
        latency: `${Date.now() - start}ms`,
        shards,
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      return {
        status: "unhealthy",
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  private async checkQueueHealth(): Promise<any> {
    try {
      const isHealthy = await this.redis.isHealthy();
      return {
        status: isHealthy ? "healthy" : "degraded",
        redis: isHealthy,
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      return {
        status: "unhealthy",
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  private async getApiMetrics() {
    // try cache first
    const cached = await this.tryRedisGet("api:metrics");
    if (cached) {
      return JSON.parse(cached);
    }

    // fallback to database or default
    const metrics = await GlobalPrisma.apiMetric.findFirst({
      orderBy: { createdAt: "desc" },
    });

    return (
      metrics || {
        errorRate5xx: 0,
        errorRate4xx: 0,
        avgLatencyMs: 0,
        p95LatencyMs: 0,
        requestsPerMinute: 0,
      }
    );
  }

  async getEarlyAccessRequests(filters: {
    role?: string;
    country?: string;
    search?: string;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
  }) {
    const limit = filters.limit || 50;
    const offset = filters.offset || 0;

    const where: any = {};

    if (filters.role) where.role = filters.role;
    if (filters.country) where.country = filters.country;
    if (filters.search) {
      where.OR = [
        { email: { contains: filters.search, mode: "insensitive" } },
        { message: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    if (filters.startDate || filters.endDate) {
      where.createdAt = {};
      if (filters.startDate) where.createdAt.gte = filters.startDate;
      if (filters.endDate) where.createdAt.lte = filters.endDate;
    }

    const [requests, total] = await Promise.all([
      GlobalPrisma.earlyAccessRequest.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { createdAt: "desc" },
      }),
      GlobalPrisma.earlyAccessRequest.count({ where }),
    ]);

    return { requests, total, limit, offset };
  }

  async getEarlyAccessStats() {
    const [total, byRole, byCountry, last7Days, last30Days] = await Promise.all(
      [
        GlobalPrisma.earlyAccessRequest.count(),
        GlobalPrisma.earlyAccessRequest.groupBy({
          by: ["role"],
          _count: true,
        }),
        GlobalPrisma.earlyAccessRequest.groupBy({
          by: ["country"],
          _count: true,
          orderBy: {
            _count: {
              country: "desc",
            },
          },
          take: 10,
        }),
        GlobalPrisma.earlyAccessRequest.count({
          where: {
            createdAt: {
              gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
            },
          },
        }),
        GlobalPrisma.earlyAccessRequest.count({
          where: {
            createdAt: {
              gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
            },
          },
        }),
      ],
    );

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

  async exportEarlyAccessRequests(filters?: {
    role?: string;
    country?: string;
    startDate?: Date;
    endDate?: Date;
  }) {
    const where: any = {};

    if (filters?.role) where.role = filters.role;
    if (filters?.country) where.country = filters.country;

    if (filters?.startDate || filters?.endDate) {
      where.createdAt = {};
      if (filters.startDate) where.createdAt.gte = filters.startDate;
      if (filters.endDate) where.createdAt.lte = filters.endDate;
    }

    const requests = await GlobalPrisma.earlyAccessRequest.findMany({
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

  async toggleMaintenanceMode(enabled: boolean, adminId: string) {
    await this.setSystemFlag("system:maintenance_mode", enabled);

    AuditLogger.audit("system.maintenance_mode.toggled", {
      actor: adminId,
      actorType: "ADMIN",
      metadata: { enabled },
    });

    return { maintenanceMode: enabled };
  }

  async togglePayments(enabled: boolean, adminId: string) {
    await this.setSystemFlag("system:payments_enabled", enabled);

    AuditLogger.audit("system.payments.toggled", {
      actor: adminId,
      actorType: "ADMIN",
      metadata: { enabled },
    });

    return { paymentsEnabled: enabled };
  }

  async toggleRiskEngine(enabled: boolean, adminId: string) {
    await this.setSystemFlag("system:risk_engine_enabled", enabled);

    AuditLogger.audit("system.risk_engine.toggled", {
      actor: adminId,
      actorType: "ADMIN",
      metadata: { enabled },
    });

    return { riskEngineEnabled: enabled };
  }

  async toggleWebhooks(enabled: boolean, adminId: string) {
    await this.setSystemFlag("system:webhooks_enabled", enabled);

    AuditLogger.audit("system.webhooks.toggled", {
      actor: adminId,
      actorType: "ADMIN",
      metadata: { enabled },
    });

    return { webhooksEnabled: enabled };
  }

  // ==================== MERCHANT MANAGEMENT ====================
  async searchMerchants(filters: MerchantSearchFilters) {
    const limit = filters.limit || 50;
    const offset = filters.offset || 0;

    return this.shardRouter.executeGlobal(async (db) => {
      const where: any = {};

      if (filters.merchantId) where.id = filters.merchantId;
      if (filters.name) {
        where.businessName = { contains: filters.name, mode: "insensitive" };
      }
      if (filters.tier) where.tier = filters.tier;
      if (filters.kycStatus) where.kycStatus = filters.kycStatus;
      if (filters.status === "suspended") where.isSuspended = true;
      else if (filters.status === "active") where.isSuspended = false;

      let merchants;
      if (filters.email) {
        const globalUsers = await GlobalPrisma.globalUser.findMany({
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
      } else {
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
      const globalUsers = await GlobalPrisma.globalUser.findMany({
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

  async getMerchantProfile(merchantId: string) {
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

    if (!merchant) throw new Error("Merchant not found");

    const globalUser = await GlobalPrisma.globalUser.findUnique({
      where: { id: merchant.userId },
      select: { email: true, isActive: true },
    });

    const fraudStats = await this.shardRouter.executeScoped(
      merchant.userId,
      async (db) => {
        const [highRisk, blocked] = await Promise.all([
          db.transaction.count({
            where: {
              merchantId,
              riskLevel: RiskLevel.HIGH,
            },
          }),
          db.transaction.count({
            where: {
              merchantId,
              riskLevel: RiskLevel.BLOCKED,
            },
          }),
        ]);

        return { highRisk, blocked };
      },
    );

    const mode = EnvironmentResolver.resolve(merchant);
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
      modeDescription: EnvironmentResolver.getModeDescription(mode),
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

  async suspendMerchant(merchantId: string, reason: string, adminId: string) {
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      });

      if (!merchant) return null;
      return merchant;
    });

    if (!result) throw new Error("Merchant not found");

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

    AuditLogger.audit("merchant.suspended", {
      actor: adminId,
      actorType: "ADMIN",
      merchantId,
      metadata: { reason },
    });

    SecurityLogger.suspiciousActivity("Merchant suspended by admin", {
      merchantId,
      reason,
      adminId,
    });

    await DomainEvents.emit("merchant.suspended", {
      merchantId,
      userId: result.userId,
      reason: `Merchant suspended: ${reason}`,
    });

    return { success: true, message: "Merchant suspended" };
  }

  async unsuspendMerchant(merchantId: string, adminId: string) {
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      });

      if (!merchant) return null;
      return merchant;
    });

    if (!result) throw new Error("Merchant not found");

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

    AuditLogger.audit("merchant.unsuspended", {
      actor: adminId,
      actorType: "ADMIN",
      merchantId,
    });

    return { success: true, message: "Merchant reactivated" };
  }

  async deactivateMerchantOwner(
    merchantId: string,
    reason: string,
    adminId: string,
  ) {
    // find merchant → get owner (global user)
    const merchantResult = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      });

      return merchant;
    });

    if (!merchantResult) throw new Error("Merchant not found");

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

    await DomainEvents.emit("merchant.owner.deactivated", {
      merchantId,
      userId: merchantResult.userId,
      reason: `Merchant Owner deactivated: ${reason}`,
    });

    AuditLogger.audit("user.deactivated_by_admin", {
      actor: adminId,
      actorType: "ADMIN",
      targetUserId: userId,
      merchantId,
      metadata: { reason },
    });

    SecurityLogger.suspiciousActivity("User deactivated by admin", {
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

  async reactivateMerchantOwner(merchantId: string, adminId: string) {
    const merchantResult = await this.shardRouter.executeGlobal(async (db) => {
      return db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      });
    });

    if (!merchantResult) throw new Error("Merchant not found");

    await this.shardRouter.executeGlobal(async (db) => {
      await db.globalUser.update({
        where: { id: merchantResult.userId },
        data: {
          isActive: true,
        },
      });
    });

    AuditLogger.audit("user.reactivated_by_admin", {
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

  async flagMerchantHighRisk(
    merchantId: string,
    adminId: string,
    reason: string,
    holdPayouts: boolean = true,
  ) {
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true, tier: true },
      });

      if (!merchant) return null;
      return merchant;
    });

    if (!result) throw new Error("Merchant not found");

    if (result.tier === MerchantTier.RESTRICTED)
      throw new Error("Merchant is already flagged as high risk");

    const now = new Date();
    await this.shardRouter.executeScoped(result.userId, async (db) => {
      await db.merchant.update({
        where: { id: merchantId },
        data: {
          previousTier: result.tier, // remember what to restore on unflag
          tier: MerchantTier.RESTRICTED,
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

    AuditLogger.audit("merchant.flagged_high_risk", {
      actor: adminId,
      actorType: "ADMIN",
      merchantId,
      metadata: { reason, holdPayouts },
    });

    await DomainEvents.emit("merchant.updated", {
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

  async unflagMerchantHighRisk(
    merchantId: string,
    adminId: string,
    reason: string,
    releasePayouts: boolean = true,
  ) {
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true, tier: true, previousTier: true },
      });
      return merchant;
    });

    if (!result) throw new Error("Merchant not found");
    if (result.tier !== MerchantTier.RESTRICTED) {
      throw new Error("Merchant is not currently flagged as high risk");
    }

    // fall back to NEW if previousTier was never set (e.g. legacy rows
    // flagged before this field existed)
    const restoredTier = result.previousTier ?? MerchantTier.NEW;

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

    AuditLogger.audit("merchant.unflagged_high_risk", {
      actor: adminId,
      actorType: "ADMIN",
      merchantId,
      metadata: { reason, restoredTier, releasePayouts },
    });

    await DomainEvents.emit("merchant.updated", {
      merchantId,
      userId: result.userId,
    });

    return {
      success: true,
      message: `Merchant unflagged. Tier restored to ${restoredTier}.`,
    };
  }

  async setMerchantPayoutHold(
    merchantId: string,
    adminId: string,
    held: boolean,
    reason?: string,
  ) {
    const result = await this.shardRouter.executeGlobal((db) =>
      db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      }),
    );
    if (!result) throw new Error("Merchant not found");

    const now = new Date();

    await this.shardRouter.executeScoped(result.userId, (db) =>
      db.merchant.update({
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
      }),
    );

    AuditLogger.audit(
      held ? "merchant.payouts.held" : "merchant.payouts.released",
      {
        actor: adminId,
        actorType: "ADMIN",
        merchantId,
        metadata: { reason },
      },
    );

    return { success: true, payoutsHeld: held };
  }

  // ==================== COMPLIANCE ====================

  async getComplianceOverview() {
    return this.shardRouter.executeGlobal(async (db) => {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const [
        totalMerchants,
        restrictedMerchants,
        suspendedMerchants,
        payoutsHeldCount,
        recentlyFlagged,
        merchantsWithOpenDisputes,
        merchantsWithChargebacks,
      ] = await Promise.all([
        db.merchant.count(),

        db.merchant.count({
          where: {
            tier: MerchantTier.RESTRICTED,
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
            status: DisputeStatus.OPEN,
          },
        }),
        db.dispute.groupBy({
          by: ["merchantId"],
          where: {
            createdAt: {
              gte: thirtyDaysAgo,
            },
            status: DisputeStatus.CUSTOMER_WON,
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

  async getRestrictedMerchants(filters: { limit?: number; offset?: number }) {
    const limit = filters.limit ?? 50;
    const offset = filters.offset ?? 0;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    return this.shardRouter.executeGlobal(async (db) => {
      const [merchants, total] = await Promise.all([
        db.merchant.findMany({
          where: {
            tier: MerchantTier.RESTRICTED,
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
            tier: MerchantTier.RESTRICTED,
          },
        }),
      ]);

      const enriched = await Promise.all(
        merchants.map(async (merchant) => {
          const [
            todayTransactions,
            successfulTransactions,
            totalDisputes,
            openDisputes,
            merchantWon,
            customerWon,
          ] = await Promise.all([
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
                status: TransactionStatus.SUCCEEDED,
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
                status: DisputeStatus.OPEN,
              },
            }),
            db.dispute.count({
              where: {
                merchantId: merchant.id,
                status: DisputeStatus.MERCHANT_WON,
              },
            }),
            db.dispute.count({
              where: {
                merchantId: merchant.id,
                status: DisputeStatus.CUSTOMER_WON,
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
            disputeRate:
              successfulTransactions > 0
                ? totalDisputes / successfulTransactions
                : 0,
            chargebackRate:
              successfulTransactions > 0
                ? customerWon / successfulTransactions
                : 0,
          };
        }),
      );

      return {
        merchants: enriched,
        total,
        limit,
        offset,
      };
    });
  }

  // ==================== KYC REVIEW ====================
  async approveKYC(
    merchantId: string,
    adminId: string,
    limitedLive: boolean,
    reviewNotes?: string,
  ) {
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { id: true, userId: true, kycStatus: true },
      });
      return merchant;
    });

    if (!result) throw new Error("Merchant not found");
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

      await DomainEvents.emit("merchant.kyc.approved", {
        merchantId: merchant.id,
        userId: merchant.userId,
        limitedLive,
      });

      AuditLogger.audit("kyc.approved", {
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

  async rejectKYC(merchantId: string, adminId: string, reason: string) {
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { id: true, userId: true, kycStatus: true },
      });
      return merchant;
    });

    if (!result) throw new Error("Merchant not found");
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

      AuditLogger.audit("kyc.rejected", {
        actor: adminId,
        actorType: "ADMIN",
        merchantId,
        metadata: { reason },
      });

      return { success: true, message: "KYC rejected" };
    });
  }

  async revokeKYC(merchantId: string, adminId: string, reason: string) {
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { id: true, userId: true, kycStatus: true },
      });
      return merchant;
    });

    if (!result) throw new Error("Merchant not found");
    if (result.kycStatus !== "APPROVED") {
      throw new Error(
        `Cannot revoke KYC — merchant is ${result.kycStatus}, not APPROVED`,
      );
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

      await DomainEvents.emit("merchant.kyc.revoked", {
        merchantId: merchant.id,
        userId: merchant.userId,
        reason: `KYC revoked: ${reason}`,
      });

      AuditLogger.audit("kyc.revoked", {
        actor: adminId,
        actorType: "ADMIN",
        merchantId,
        metadata: { reason },
      });

      SecurityLogger.suspiciousActivity("Merchant KYC revoked by admin", {
        merchantId,
        reason,
        adminId,
      });

      return { success: true, message: "KYC revoked. Live access disabled." };
    });
  }

  // ==================== KYC QUEUE ====================
  async getKYCQueue(filters: { limit?: number; offset?: number }) {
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

  async getKYCSubmissionDetails(merchantId: string) {
    const merchant = await this.shardRouter.executeGlobal((db) =>
      db.merchant.findUnique({
        where: { id: merchantId },
        select: {
          id: true,
          businessName: true,
          businessCountry: true,
          kycStatus: true,
          kycSubmissions: { orderBy: { submittedAt: "desc" }, take: 1 },
        },
      }),
    );

    if (!merchant) throw new Error("Merchant not found");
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
  async searchTransactions(filters: TransactionFilters) {
    const limit = filters.limit || 50;
    const offset = filters.offset || 0;

    return this.shardRouter.executeGlobal(async (db) => {
      const where: WhereSearchTransaction = {};
      if (filters.merchantId) where.merchantId = filters.merchantId;
      if (filters.status) where.status = filters.status;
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

      if (filters.decision === "blocked") where.riskLevel = RiskLevel.BLOCKED;
      else if (filters.decision === "review") where.riskLevel = RiskLevel.HIGH;

      if (filters.startDate || filters.endDate) {
        where.createdAt = {};
        if (filters.startDate) where.createdAt.gte = filters.startDate;
        if (filters.endDate) where.createdAt.lte = filters.endDate;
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
        const metadata = (tx.metadata as any) || {};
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

  async getTransactionDetails(transactionId: string) {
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

    if (!transaction) throw new Error("Transaction not found");

    const metadata = (transaction.metadata as any) || {};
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

  async addTransactionNote(
    transactionId: string,
    note: string,
    adminId: string,
  ) {
    const tx = await this.shardRouter.executeGlobal((db) =>
      db.transaction.findUnique({
        where: { id: transactionId },
        select: { merchantId: true, metadata: true },
      }),
    );

    if (!tx) throw new Error("Transaction not found");

    const metadata = (tx.metadata as any) || {};
    const notes = [...(metadata.adminNotes || [])].slice(-9);

    notes.push({ note, adminId, timestamp: new Date().toISOString() });

    await this.shardRouter.executeScoped(tx.merchantId, (db) =>
      db.transaction.update({
        where: { id: transactionId },
        data: {
          metadata: { ...metadata, adminNotes: notes },
        },
      }),
    );

    AuditLogger.audit("transaction.note.added", {
      actor: adminId,
      actorType: "ADMIN",
      resource: "transaction",
      resourceId: transactionId,
    });

    return { success: true };
  }

  async markTransactionFraud(
    transactionId: string,
    isFraud: boolean,
    adminId: string,
  ) {
    const tx = await this.shardRouter.executeGlobal((db) =>
      db.transaction.findUnique({
        where: { id: transactionId },
      }),
    );

    if (!tx) throw new Error("Transaction not found");

    await this.shardRouter.executeScoped(tx.merchantId, (db) =>
      db.transaction.update({
        where: { id: transactionId },
        data: {
          isFraud,
          riskLevel: isFraud ? RiskLevel.BLOCKED : RiskLevel.LOW,
          fraudLabeledAt: new Date(),
          fraudLabeledBy: adminId,
        },
      }),
    );

    AuditLogger.audit("transaction.fraud.updated", {
      actor: adminId,
      actorType: "ADMIN",
      resource: "transaction",
      resourceId: transactionId,
      metadata: { isFraud },
    });

    return { success: true };
  }

  // ==================== RISK ENGINE CONTROL ====================
  async getRiskEngineConfig(): Promise<RiskEngineConfig> {
    // Try Redis cache first
    const cached = await this.tryRedisGet("risk:engine:config");
    if (cached) {
      return JSON.parse(cached);
    }

    // Fallback to database
    const dbConfig = await GlobalPrisma.riskEngineConfig.findFirst({
      orderBy: { updatedAt: "desc" },
    });

    if (dbConfig) {
      const config = {
        enabled: dbConfig.enabled,
        mode: dbConfig.mode as "heuristic" | "ml_v1" | "shadow",
        thresholds: dbConfig.thresholds as any,
        signals: dbConfig.signals as any,
      };

      // Cache for next time
      await this.tryRedisSet("risk:engine:config", JSON.stringify(config), 300);

      return config;
    }

    // Default config if nothing exists
    const defaultConfig: RiskEngineConfig = {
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
    await GlobalPrisma.riskEngineConfig.create({
      data: {
        enabled: defaultConfig.enabled,
        mode: defaultConfig.mode,
        thresholds: defaultConfig.thresholds as any,
        signals: defaultConfig.signals as any,
      },
    });

    return defaultConfig;
  }

  async updateRiskEngineConfig(
    config: Partial<RiskEngineConfig>,
    adminId: string,
  ) {
    const current = await this.getRiskEngineConfig();
    const updated = { ...current, ...config };

    // Update database (source of truth)
    await GlobalPrisma.riskEngineConfig.create({
      data: {
        enabled: updated.enabled,
        mode: updated.mode,
        thresholds: updated.thresholds as any,
        signals: updated.signals as any,
        updatedBy: adminId,
      },
    });

    // Update cache
    await this.tryRedisSet("risk:engine:config", JSON.stringify(updated), 300);

    AuditLogger.audit("risk_engine.config.updated", {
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
            riskLevel: RiskLevel.LOW,
            createdAt: { gte: startDate },
          },
        }),
        db.transaction.count({
          where: {
            riskLevel: RiskLevel.MEDIUM,
            createdAt: { gte: startDate },
          },
        }),
        db.transaction.count({
          where: {
            riskLevel: RiskLevel.HIGH,
            createdAt: { gte: startDate },
          },
        }),
        db.transaction.count({
          where: {
            riskLevel: RiskLevel.BLOCKED,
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
  async getWebhookStats(merchantId?: string) {
    return this.shardRouter.executeGlobal(async (db) => {
      const where: any = merchantId ? { merchantId } : {};

      const [total, pending, succeeded, failed] = await Promise.all([
        db.webhook.count({ where }),
        db.webhook.count({
          where: { ...where, status: WebhookStatus.PENDING },
        }),
        db.webhook.count({
          where: { ...where, status: WebhookStatus.SUCCEEDED },
        }),
        db.webhook.count({ where: { ...where, status: WebhookStatus.FAILED } }),
      ]);

      return { total, pending, succeeded, failed };
    });
  }

  async retryWebhook(webhookId: string, adminId: string) {
    const webhook = await this.shardRouter.executeGlobal((db) =>
      db.webhook.findUnique({
        where: { id: webhookId },
      }),
    );

    if (!webhook) throw new Error("Webhook not found");
    if (webhook.attempts >= 5) throw new Error("Retry limit reached");

    await this.shardRouter.executeScoped(webhook.merchantId, (db) =>
      db.webhook.update({
        where: { id: webhookId },
        data: {
          status: WebhookStatus.RETRYING,
          nextRetryAt: new Date(),
        },
      }),
    );

    AuditLogger.audit("webhook.retry.admin", {
      actor: adminId,
      actorType: "ADMIN",
      resource: "webhook",
      resourceId: webhookId,
    });

    return { success: true, webhookId };
  }

  async pauseMerchantWebhooks(merchantId: string, adminId: string) {
    // Store pause state in database
    await this.shardRouter.executeScoped(merchantId, (db) =>
      db.merchant.update({
        where: { id: merchantId },
        data: {
          webhooksPaused: true,
          webhooksPausedAt: new Date(),
          webhooksPausedBy: adminId,
        },
      }),
    );

    // Also set in Redis for quick checks (optional)
    await this.tryRedisSet(`webhook:paused:${merchantId}`, "true", 86400);

    await this.cancelPendingWebhooks(merchantId);

    AuditLogger.audit("merchant.webhooks.paused", {
      actor: adminId,
      actorType: "ADMIN",
      merchantId,
    });

    return { success: true };
  }

  private async cancelPendingWebhooks(merchantId: string) {
    await this.shardRouter.executeScoped(merchantId, (db) =>
      db.webhook.updateMany({
        where: {
          merchantId,
          status: WebhookStatus.PENDING,
        },
        data: {
          status: WebhookStatus.CANCELLED,
          errorMessage: "Paused by admin",
        },
      }),
    );
  }

  async activateGlobalKillSwitch(reason: string, activatedBy: string) {
    await GlobalPrisma.adminEmergencyControl.updateMany({
      data: {
        globalDisabled: true,
        reason,
        activatedBy,
        activatedAt: new Date(),
      },
    });

    await this.redis.set("admin:emergency:global", "true");

    Logger.warn("GLOBAL ADMIN KILL SWITCH ACTIVATED", {
      reason,
      activatedBy,
    });
  }

  async deactivateGlobalKillSwitch(activatedBy: string) {
    await GlobalPrisma.adminEmergencyControl.updateMany({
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
  async getAuditLogs(filters: {
    merchantId?: string;
    userId?: string;
    action?: string;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
  }) {
    const limit = filters.limit || 50;
    const offset = filters.offset || 0;

    return this.shardRouter.executeGlobal(async (db) => {
      const where: any = {};

      if (filters.merchantId) where.merchantId = filters.merchantId;
      if (filters.userId) where.userId = filters.userId;
      if (filters.action) where.action = filters.action;

      if (filters.startDate || filters.endDate) {
        where.createdAt = {};
        if (filters.startDate) where.createdAt.gte = filters.startDate;
        if (filters.endDate) where.createdAt.lte = filters.endDate;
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
  private async tryRedisSet(
    key: string,
    value: string,
    ttl?: number,
  ): Promise<void> {
    try {
      if (this.redis.isConnected()) {
        await this.redis.set(key, value, ttl);
      }
    } catch (err) {
      // Redis failure is not critical - just log
      Logger.warn("Redis SET failed (non-critical)", { key });
    }
  }

  private async tryRedisGet(key: string): Promise<string | null> {
    try {
      if (this.redis.isConnected()) {
        return await this.redis.get(key);
      }
    } catch (err) {
      // Silently fail and use database fallback
    }
    return null;
  }

  private safeParse(raw: string): any {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  private maskBankAccount(raw: string): any {
    const parsed = this.safeParse(raw);
    if (!parsed) return null;
    return {
      accountHolderName: parsed.accountHolderName,
      bankName: parsed.bankName,
      accountNumberMasked: parsed.accountNumber
        ? `****${String(parsed.accountNumber).slice(-4)}`
        : undefined,
    };
  }
}
