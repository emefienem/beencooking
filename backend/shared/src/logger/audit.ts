import { Environment } from "@shared/generated/prisma";
import { Logger } from "./logger";
import { ShardRouter } from "@shared/database/shard-router";

export class AuditService {
  constructor(private readonly shardRouter: ShardRouter) {}

  async log(params: {
    environment: Environment;
    merchantId?: string;
    userId?: string;
    actor: string;
    actorType?: "USER" | "MERCHANT" | "CUSTOMER" | "SYSTEM";
    action: string;
    resource?: string;
    resourceId?: string;
    ipAddress?: string;
    userAgent?: string;
    metadata?: Record<string, any>;
  }) {
    try {
      // write to global DB (all shards)
      await this.shardRouter.executeGlobal(async (db) => {
        await db.auditLog.create({
          data: {
            environment: params.environment,
            merchantId: params.merchantId,
            userId: params.userId,
            actor: params.actor,
            actorType: params.actorType,
            action: params.action,
            resource: params.resource,
            resourceId: params.resourceId,
            ipAddress: params.ipAddress,
            userAgent: params.userAgent,
            metadata: params.metadata ?? {},
          },
        });
      });

      // also log via Winston
      Logger.audit(params.action, {
        actor: params.actor,
        actorType: params.actorType,
        merchantId: params.merchantId,
        userId: params.userId,
        resource: params.resource,
        resourceId: params.resourceId,
      });
    } catch (err: any) {
      Logger.error("Failed to write audit log", {
        action: params.action,
        error: err.message,
      });
    }
  }

  // fetch logs for a merchant (scoped access)
  async getMerchantLogs(
    merchantId: string,
    environment: Environment,
    limit = 50
  ) {
    return this.shardRouter.executeGlobal(async (db) => {
      return db.auditLog.findMany({
        where: { merchantId, environment },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: {
          id: true,
          action: true,
          actor: true,
          actorType: true,
          resource: true,
          resourceId: true,
          ipAddress: true,
          userAgent: true,
          metadata: true,
          createdAt: true,
          environment: true,
        },
      });
    });
  }

  // admin / global fetch (optional filters)
  async getAllLogs(
    filters?: {
      merchantId?: string;
      environment: Environment;
      userId?: string;
      action?: string;
      actorType?: string;
      startDate?: Date;
      endDate?: Date;
    },
    limit = 100
  ) {
    return this.shardRouter.executeGlobal(async (db) => {
      const where: any = {
        environment: filters?.environment,
      };

      if (filters?.merchantId) where.merchantId = filters.merchantId;
      if (filters?.userId) where.userId = filters.userId;
      if (filters?.action) where.action = filters.action;
      if (filters?.actorType) where.actorType = filters.actorType;

      if (filters?.startDate || filters?.endDate) {
        where.createdAt = {};
        if (filters.startDate) where.createdAt.gte = filters.startDate;
        if (filters.endDate) where.createdAt.lte = filters.endDate;
      }
      return db.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        select: {
          id: true,
          action: true,
          actor: true,
          actorType: true,
          resource: true,
          resourceId: true,
          ipAddress: true,
          userAgent: true,
          metadata: true,
          createdAt: true,
          environment: true,
          merchantId: true,
          userId: true,
        },
      });
    });
  }
}
