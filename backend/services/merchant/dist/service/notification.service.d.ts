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
export declare class NotificationService {
    private shardRouter;
    constructor(shardRouter: ShardRouter);
    create(input: CreateNotificationInput): Promise<{
        id: string;
        userId: string;
        createdAt: Date;
        environment: import("@shared/generated/prisma").$Enums.Environment | null;
        merchantId: string;
        type: import("@shared/generated/prisma").$Enums.NotificationType;
        title: string;
        body: string;
        metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        read: boolean;
        readAt: Date | null;
    }>;
    list(merchantId: string, userId: string, opts?: {
        unreadOnly?: boolean;
        limit?: number;
        offset?: number;
    }): Promise<{
        id: string;
        userId: string;
        createdAt: Date;
        environment: import("@shared/generated/prisma").$Enums.Environment | null;
        merchantId: string;
        type: import("@shared/generated/prisma").$Enums.NotificationType;
        title: string;
        body: string;
        metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        read: boolean;
        readAt: Date | null;
    }[]>;
    unreadCount(merchantId: string, userId: string): Promise<number>;
    markRead(notificationId: string, merchantId: string, userId: string): Promise<{
        id: string;
        userId: string;
        createdAt: Date;
        environment: import("@shared/generated/prisma").$Enums.Environment | null;
        merchantId: string;
        type: import("@shared/generated/prisma").$Enums.NotificationType;
        title: string;
        body: string;
        metadata: import("@shared/generated/prisma/runtime/library").JsonValue | null;
        read: boolean;
        readAt: Date | null;
    }>;
    markAllRead(merchantId: string, userId: string): Promise<import("@shared/generated/prisma").Prisma.BatchPayload>;
}
