import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import {
  SupportTicketPriority,
  SupportTicketStatus,
} from "@shared/generated/prisma";
import { KafkaProducer } from "../kafka/producer";

export interface CreateSupportTicketInput {
  userId: string;
  merchantId?: string;
  category: string;
  subject: string;
  message: string;
}

export class SupportService {
  constructor(
    private shardRouter: ShardRouter,
    private kafka: KafkaProducer,
  ) {}

  async createTicket(input: CreateSupportTicketInput) {
    const category = input.category.trim();
    const subject = input.subject.trim();
    const message = input.message.trim();

    if (!subject) {
      throw new Error("Subject is required");
    }

    if (message.length < 20) {
      throw new Error("Message must be at least 20 characters");
    }

    const ticket = await this.shardRouter.executeScoped(
      input.userId,
      async (db) => {
        return db.supportTicket.create({
          data: {
            userId: input.userId,
            merchantId: input.merchantId ?? null,
            category,
            subject,
            message,
            status: SupportTicketStatus.OPEN,
            priority: SupportTicketPriority.NORMAL,
          },
        });
      },
    );

    this.kafka
      .publishSupportTicketCreated({
        ticketId: ticket.id,
        userId: input.userId,
        merchantId: input.merchantId,
        category: ticket.category,
        subject: ticket.subject,
        message: ticket.message,
        createdAt: ticket.createdAt.toISOString(),
      })
      .catch((error) => {
        Logger.error("Failed to publish support.ticket.created", {
          ticketId: ticket.id,
          error: error.message,
        });
      });

    return ticket;
  }
}
