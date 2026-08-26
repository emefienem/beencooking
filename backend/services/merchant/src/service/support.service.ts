// backend/services/merchant/src/service/support.service.ts
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import {
  SupportTicketPriority,
  SupportTicketStatus,
} from "@shared/generated/prisma";
import { KafkaProducer } from "../kafka/producer";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";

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

function validateTicketFields(subject: string, message: string) {
  const trimmedSubject = subject?.trim();
  const trimmedMessage = message?.trim();

  if (!trimmedSubject) {
    throw new Error("Subject is required");
  }
  if (!trimmedMessage || trimmedMessage.length < 20) {
    throw new Error("Message must be at least 20 characters");
  }

  return { subject: trimmedSubject, message: trimmedMessage };
}

export class SupportService {
  constructor(
    private shardRouter: ShardRouter,
    private kafka: KafkaProducer,
  ) {}

  async createAuthenticatedTicket(input: CreateAuthenticatedTicketInput) {
    const { subject, message } = validateTicketFields(
      input.subject,
      input.message,
    );
    const category = input.category.trim();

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

    await this.publishTicketCreated(ticket);
    return ticket;
  }

  async createPublicTicket(input: CreatePublicTicketInput) {
    const { subject, message } = validateTicketFields(
      input.subject,
      input.message,
    );
    const category = input.category.trim();
    const email = input.email?.trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("A valid email is required");
    }

    const ticket = await this.shardRouter.executeGlobal(async (db) => {
      return db.supportTicket.create({
        data: {
          userId: null,
          merchantId: null,
          requesterEmail: email,
          requesterName: input.name?.trim() || null,
          category,
          subject,
          message,
          status: SupportTicketStatus.OPEN,
          priority: SupportTicketPriority.NORMAL,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
        },
      });
    });

    if (!ticket) throw new Error("Failed to create support ticket");

    await this.publishTicketCreated(ticket);
    return ticket;
  }

  private async publishTicketCreated(ticket: {
    id: string;
    userId: string | null;
    merchantId: string | null;
    requesterEmail: string | null;
    category: string;
    subject: string;
    createdAt: Date;
  }) {
    if (!this.kafka) return;
    if (!SystemFlagGuard.isWebhooksEnabled()) return;

    try {
      await this.kafka.publishSupportTicketCreated({
        ticketId: ticket.id,
        userId: ticket.userId,
        merchantId: ticket.merchantId,
        requesterEmail: ticket.requesterEmail,
        category: ticket.category,
        subject: ticket.subject,
        createdAt: ticket.createdAt.toISOString(),
      });
    } catch (error: any) {
      Logger.error("Failed to publish support.ticket.created", {
        ticketId: ticket.id,
        error: error.message,
      });
    }
  }
}
