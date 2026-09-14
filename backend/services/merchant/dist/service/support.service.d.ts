import { ShardRouter } from "@shared/database/shard-router";
import { KafkaProducer } from "../kafka/producer";
export interface CreateAuthenticatedTicketInput {
    userId: string;
    merchantId?: string;
    category: string;
    subject: string;
    message: string;
}
export interface CreatePublicTicketInput {
    name?: string;
    email: string;
    category: string;
    subject: string;
    message: string;
    ipAddress?: string;
    userAgent?: string;
}
export declare class SupportService {
    private shardRouter;
    private kafka;
    constructor(shardRouter: ShardRouter, kafka: KafkaProducer);
    createAuthenticatedTicket(input: CreateAuthenticatedTicketInput): Promise<{
        message: string;
        id: string;
        userId: string | null;
        createdAt: Date;
        updatedAt: Date;
        merchantId: string | null;
        status: import("@shared/generated/prisma").$Enums.SupportTicketStatus;
        requesterEmail: string | null;
        requesterName: string | null;
        category: string;
        subject: string;
        priority: import("@shared/generated/prisma").$Enums.SupportTicketPriority;
        ipAddress: string | null;
        userAgent: string | null;
        resolvedAt: Date | null;
    }>;
    createPublicTicket(input: CreatePublicTicketInput): Promise<{
        message: string;
        id: string;
        userId: string | null;
        createdAt: Date;
        updatedAt: Date;
        merchantId: string | null;
        status: import("@shared/generated/prisma").$Enums.SupportTicketStatus;
        requesterEmail: string | null;
        requesterName: string | null;
        category: string;
        subject: string;
        priority: import("@shared/generated/prisma").$Enums.SupportTicketPriority;
        ipAddress: string | null;
        userAgent: string | null;
        resolvedAt: Date | null;
    }>;
    private publishTicketCreated;
}
