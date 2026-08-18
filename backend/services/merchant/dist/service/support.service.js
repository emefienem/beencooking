"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupportService = void 0;
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
class SupportService {
    constructor(shardRouter, kafka) {
        this.shardRouter = shardRouter;
        this.kafka = kafka;
    }
    async createTicket(input) {
        const category = input.category.trim();
        const subject = input.subject.trim();
        const message = input.message.trim();
        if (!subject) {
            throw new Error("Subject is required");
        }
        if (message.length < 20) {
            throw new Error("Message must be at least 20 characters");
        }
        const ticket = await this.shardRouter.executeScoped(input.userId, async (db) => {
            return db.supportTicket.create({
                data: {
                    userId: input.userId,
                    merchantId: input.merchantId ?? null,
                    category,
                    subject,
                    message,
                    status: prisma_1.SupportTicketStatus.OPEN,
                    priority: prisma_1.SupportTicketPriority.NORMAL,
                },
            });
        });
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
            logger_1.Logger.error("Failed to publish support.ticket.created", {
                ticketId: ticket.id,
                error: error.message,
            });
        });
        return ticket;
    }
}
exports.SupportService = SupportService;
