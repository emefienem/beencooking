// backend/services/merchant/src/controller/notification.ts
import { Router, Request, Response } from "express";
import { NotificationService } from "../service/notification.service";
import { authenticate } from "../http/middleware";

export class NotificationController {
  public router: Router;

  constructor(private notificationService: NotificationService) {
    this.router = Router();
    this.router.get("/v1/notifications", authenticate, this.list.bind(this));
    this.router.get(
      "/v1/notifications/unread-count",
      authenticate,
      this.unreadCount.bind(this),
    );
    this.router.post(
      "/v1/notifications/:id/read",
      authenticate,
      this.markRead.bind(this),
    );
    this.router.post(
      "/v1/notifications/read-all",
      authenticate,
      this.markAllRead.bind(this),
    );
  }

  private async list(req: Request, res: Response) {
    if (!req.merchant || !req.user)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const unreadOnly = req.query.unreadOnly === "true";
      const limit = req.query.limit
        ? parseInt(req.query.limit as string)
        : undefined;
      const offset = req.query.offset
        ? parseInt(req.query.offset as string)
        : undefined;
      const notifications = await this.notificationService.list(
        req.merchant.id,
        req.user.userId,
        {
          unreadOnly,
          limit,
          offset,
        },
      );
      res.json({ success: true, data: notifications });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  private async unreadCount(req: Request, res: Response) {
    if (!req.merchant || !req.user)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const count = await this.notificationService.unreadCount(
        req.merchant.id,
        req.user.userId,
      );
      res.json({ success: true, data: { count } });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  private async markRead(req: Request, res: Response) {
    if (!req.merchant || !req.user)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const notification = await this.notificationService.markRead(
        req.params.id,
        req.merchant.id,
        req.user.userId,
      );
      res.json({ success: true, data: notification });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  private async markAllRead(req: Request, res: Response) {
    if (!req.merchant || !req.user)
      return res.status(403).json({ error: "Merchant access required" });
    try {
      const result = await this.notificationService.markAllRead(
        req.merchant.id,
        req.user.userId,
      );
      res.json({ success: true, data: { count: result.count } });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }
}
