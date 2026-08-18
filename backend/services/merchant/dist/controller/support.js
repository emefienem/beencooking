"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupportController = void 0;
const express_1 = require("express");
const logger_1 = require("@shared/logger/logger");
class SupportController {
    constructor(supportService) {
        this.supportService = supportService;
        this.router = (0, express_1.Router)();
        this.initializeRoutes();
    }
    initializeRoutes() {
        this.router.post("/tickets", this.createTicket.bind(this));
    }
    async createTicket(req, res) {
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
                return res.status(400).json({
                    success: false,
                    error: "Category is required",
                });
            }
            if (!subject?.trim()) {
                return res.status(400).json({
                    success: false,
                    error: "Subject is required",
                });
            }
            if (!message?.trim() || message.trim().length < 20) {
                return res.status(400).json({
                    success: false,
                    error: "Message must be at least 20 characters",
                });
            }
            const ticket = await this.supportService.createTicket({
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
            logger_1.Logger.error("Failed to create support ticket", {
                error: error.message,
            });
            return res.status(500).json({
                success: false,
                error: "Unable to create support ticket",
            });
        }
    }
}
exports.SupportController = SupportController;
