"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupportController = void 0;
// backend/services/payment/src/controller/support.ts
const express_1 = require("express");
const logger_1 = require("@shared/logger/logger");
const logger_2 = require("@shared/logger/logger");
class SupportController {
    constructor(supportService, redisClient) {
        this.supportService = supportService;
        this.redisClient = redisClient;
        this.router = (0, express_1.Router)();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // Authenticated — dashboard support, expects auth middleware upstream
        // to have populated req.user.
        this.router.post("/support/tickets", this.createAuthenticatedTicket.bind(this));
        // Public — no auth required. Rate-limited by IP since it's an open
        // endpoint anyone can POST to.
        this.router.post("/public/support/tickets", this.createPublicTicket.bind(this));
    }
    async createAuthenticatedTicket(req, res) {
        try {
            const user = req.user;
            if (!user?.id) {
                return res.status(401).json({
                    success: false,
                    error: "Unauthorized",
                });
            }
            const { category, subject, message } = req.body;
            if (!category) {
                return res
                    .status(400)
                    .json({ success: false, error: "Category is required" });
            }
            const ticket = await this.supportService.createAuthenticatedTicket({
                userId: user.id,
                merchantId: user.merchantId,
                category,
                subject,
                message,
            });
            return res.status(201).json({
                success: true,
                ticket: {
                    id: ticket.id,
                    category: ticket.category,
                    subject: ticket.subject,
                    status: ticket.status,
                    createdAt: ticket.createdAt,
                },
            });
        }
        catch (error) {
            const status = error.message?.includes("required") ||
                error.message?.includes("characters")
                ? 400
                : 500;
            logger_1.Logger.error("Failed to create support ticket", {
                error: error.message,
            });
            return res.status(status).json({
                success: false,
                error: status === 400 ? error.message : "Unable to create support ticket",
            });
        }
    }
    async createPublicTicket(req, res) {
        try {
            const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0] ||
                req.socket.remoteAddress ||
                "";
            const rateLimitKey = `rate:ip:public-support:${ipAddress}`;
            // 5 tickets per hour per IP — generous enough for a real user hitting
            // account-access trouble, tight enough to blunt a script.
            const allowed = await this.redisClient.checkRateLimit(rateLimitKey, 5, 3600);
            if (!allowed) {
                logger_2.SecurityLogger.rateLimitExceeded(ipAddress, "/public/tickets");
                return res.status(429).json({
                    success: false,
                    error: "Too many requests. Please try again later.",
                });
            }
            const { name, email, category, subject, message } = req.body;
            if (!category) {
                return res
                    .status(400)
                    .json({ success: false, error: "Category is required" });
            }
            const ticket = await this.supportService.createPublicTicket({
                name,
                email,
                category,
                subject,
                message,
                ipAddress,
                userAgent: req.headers["user-agent"],
            });
            if (!ticket)
                return res.status(400).json({ message: "Ticket does not exist" });
            return res.status(201).json({
                success: true,
                ticket: {
                    id: ticket.id,
                    category: ticket.category,
                    subject: ticket.subject,
                    status: ticket.status,
                    createdAt: ticket.createdAt,
                },
            });
        }
        catch (error) {
            const status = error.message?.includes("required") ||
                error.message?.includes("characters") ||
                error.message?.includes("email")
                ? 400
                : 500;
            logger_1.Logger.error("Failed to create public support ticket", {
                error: error.message,
            });
            return res.status(status).json({
                success: false,
                error: status === 400 ? error.message : "Unable to create support ticket",
            });
        }
    }
}
exports.SupportController = SupportController;
