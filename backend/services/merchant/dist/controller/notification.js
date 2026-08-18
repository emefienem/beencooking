"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationController = void 0;
// backend/services/merchant/src/controller/notification.ts
const express_1 = require("express");
const middleware_1 = require("../http/middleware");
class NotificationController {
    constructor(notificationService) {
        this.notificationService = notificationService;
        this.router = (0, express_1.Router)();
        this.router.get("/v1/notifications", middleware_1.authenticate, this.list.bind(this));
        this.router.get("/v1/notifications/unread-count", middleware_1.authenticate, this.unreadCount.bind(this));
        this.router.post("/v1/notifications/:id/read", middleware_1.authenticate, this.markRead.bind(this));
        this.router.post("/v1/notifications/read-all", middleware_1.authenticate, this.markAllRead.bind(this));
    }
    async list(req, res) {
        if (!req.merchant || !req.user)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const unreadOnly = req.query.unreadOnly === "true";
            const limit = req.query.limit
                ? parseInt(req.query.limit)
                : undefined;
            const offset = req.query.offset
                ? parseInt(req.query.offset)
                : undefined;
            const notifications = await this.notificationService.list(req.merchant.id, req.user.userId, {
                unreadOnly,
                limit,
                offset,
            });
            res.json({ success: true, data: notifications });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
    async unreadCount(req, res) {
        if (!req.merchant || !req.user)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const count = await this.notificationService.unreadCount(req.merchant.id, req.user.userId);
            res.json({ success: true, data: { count } });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
    async markRead(req, res) {
        if (!req.merchant || !req.user)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const notification = await this.notificationService.markRead(req.params.id, req.merchant.id, req.user.userId);
            res.json({ success: true, data: notification });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
    async markAllRead(req, res) {
        if (!req.merchant || !req.user)
            return res.status(403).json({ error: "Merchant access required" });
        try {
            const result = await this.notificationService.markAllRead(req.merchant.id, req.user.userId);
            res.json({ success: true, data: { count: result.count } });
        }
        catch (error) {
            res.status(400).json({ success: false, error: error.message });
        }
    }
}
exports.NotificationController = NotificationController;
