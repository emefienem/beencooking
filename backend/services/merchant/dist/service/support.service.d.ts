import { ShardRouter } from "@shared/database/shard-router";
import { KafkaProducer } from "../kafka/producer";
export interface CreateSupportTicketInput {
    userId: string;
    merchantId?: string;
    category: string;
    subject: string;
    message: string;
}
export declare class SupportService {
    private shardRouter;
    private kafka;
    constructor(shardRouter: ShardRouter, kafka: KafkaProducer);
    createTicket(input: CreateSupportTicketInput): Promise<{
        id: string;
        merchantId: string | null;
        userId: string;
        createdAt: Date;
        category: string;
        subject: string;
        message: string;
        status: import("@shared/generated/prisma").$Enums.SupportTicketStatus;
        priority: import("@shared/generated/prisma").$Enums.SupportTicketPriority;
        updatedAt: Date;
        resolvedAt: Date | null;
    }>;
}
