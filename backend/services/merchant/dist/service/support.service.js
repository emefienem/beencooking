"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupportService = void 0;
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
function validateTicketFields(subject, message) {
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
class SupportService {
    constructor(shardRouter, kafka) {
        this.shardRouter = shardRouter;
        this.kafka = kafka;
    }
    async createAuthenticatedTicket(input) {
        const { subject, message } = validateTicketFields(input.subject, input.message);
        const category = input.category.trim();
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
        await this.publishTicketCreated(ticket);
        return ticket;
    }
    async createPublicTicket(input) {
        const { subject, message } = validateTicketFields(input.subject, input.message);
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
                    status: prisma_1.SupportTicketStatus.OPEN,
                    priority: prisma_1.SupportTicketPriority.NORMAL,
                    ipAddress: input.ipAddress,
                    userAgent: input.userAgent,
                },
            });
        });
        if (!ticket)
            throw new Error("Failed to create support ticket");
        await this.publishTicketCreated(ticket);
        return ticket;
    }
    async publishTicketCreated(ticket) {
        if (!this.kafka)
            return;
        if (!system_flag_guard_1.SystemFlagGuard.isWebhooksEnabled())
            return;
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
        }
        catch (error) {
            logger_1.Logger.error("Failed to publish support.ticket.created", {
                ticketId: ticket.id,
                error: error.message,
            });
        }
    }
}
exports.SupportService = SupportService;
