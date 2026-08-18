// backend/services/merchant/src/service/notification.service.ts
import { ShardRouter } from "@shared/database/shard-router";
import { NotificationType, Environment } from "@shared/generated/prisma";

export interface CreateNotificationInput {
  merchantId: string;
  merchantUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  environment?: Environment;
  metadata?: Record<string, any>;
}

export class NotificationService {
  constructor(private shardRouter: ShardRouter) {}

  async create(input: CreateNotificationInput) {
    return this.shardRouter.executeScoped(input.merchantUserId, (db) =>
      db.notification.create({
        data: {
          merchantId: input.merchantId,
          userId: input.merchantUserId,
          type: input.type,
          title: input.title,
          body: input.body,
          environment: input.environment,
          metadata: input.metadata ?? {},
        },
      }),
    );
  }

  async list(
    merchantId: string,
    userId: string,
    opts: { unreadOnly?: boolean; limit?: number; offset?: number } = {},
  ) {
    const { unreadOnly = false, limit = 30, offset = 0 } = opts;
    return this.shardRouter.executeScoped(userId, (db) =>
      db.notification.findMany({
        where: { merchantId, ...(unreadOnly ? { read: false } : {}) },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
    );
  }

  async unreadCount(merchantId: string, userId: string) {
    return this.shardRouter.executeScoped(userId, (db) =>
      db.notification.count({ where: { merchantId, read: false } }),
    );
  }

  async markRead(notificationId: string, merchantId: string, userId: string) {
    return this.shardRouter.executeScoped(userId, async (db) => {
      const existing = await db.notification.findFirst({
        where: { id: notificationId, merchantId },
      });
      if (!existing) throw new Error("Notification not found");
      return db.notification.update({
        where: { id: notificationId },
        data: { read: true, readAt: new Date() },
      });
    });
  }

  async markAllRead(merchantId: string, userId: string) {
    return this.shardRouter.executeScoped(userId, (db) =>
      db.notification.updateMany({
        where: { merchantId, read: false },
        data: { read: true, readAt: new Date() },
      }),
    );
  }
}
