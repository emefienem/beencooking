import { Request, Response, Router } from "express";
import { SupportService } from "../service/support.service";
import { Logger } from "@shared/logger/logger";

export class SupportController {
  public router: Router;

  constructor(private supportService: SupportService) {
    this.router = Router();
    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    this.router.post("/tickets", this.createTicket.bind(this));
  }

  private async createTicket(req: Request, res: Response) {
    try {
      const user = (req as any).user;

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
    } catch (error: any) {
      Logger.error("Failed to create support ticket", {
        error: error.message,
      });

      return res.status(500).json({
        success: false,
        error: "Unable to create support ticket",
      });
    }
  }
}
