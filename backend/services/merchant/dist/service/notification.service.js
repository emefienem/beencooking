"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationService = void 0;
class NotificationService {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
    }
    async create(input) {
        return this.shardRouter.executeScoped(input.merchantUserId, (db) => db.notification.create({
            data: {
                merchantId: input.merchantId,
                userId: input.merchantUserId,
                type: input.type,
                title: input.title,
                body: input.body,
                environment: input.environment,
                metadata: input.metadata ?? {},
            },
        }));
    }
    async list(merchantId, userId, opts = {}) {
        const { unreadOnly = false, limit = 30, offset = 0 } = opts;
        return this.shardRouter.executeScoped(userId, (db) => db.notification.findMany({
            where: { merchantId, ...(unreadOnly ? { read: false } : {}) },
            orderBy: { createdAt: "desc" },
            take: limit,
            skip: offset,
        }));
    }
    async unreadCount(merchantId, userId) {
        return this.shardRouter.executeScoped(userId, (db) => db.notification.count({ where: { merchantId, read: false } }));
    }
    async markRead(notificationId, merchantId, userId) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const existing = await db.notification.findFirst({
                where: { id: notificationId, merchantId },
            });
            if (!existing)
                throw new Error("Notification not found");
            return db.notification.update({
                where: { id: notificationId },
                data: { read: true, readAt: new Date() },
            });
        });
    }
    async markAllRead(merchantId, userId) {
        return this.shardRouter.executeScoped(userId, (db) => db.notification.updateMany({
            where: { merchantId, read: false },
            data: { read: true, readAt: new Date() },
        }));
    }
}
exports.NotificationService = NotificationService;
