// backend/services/webhook/src/controller/webhook.ingress.controller.ts
import { Router, Request, Response } from "express";
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import { WebhookSigner } from "../webhook.signer";
import { EncryptionService } from "@shared/utils/encryption.service";
import { authenticate } from "@shared/middleware/auth.middleware";

export class WebhookIngressController {
  public router: Router;

  constructor(private readonly shardRouter: ShardRouter) {
    this.router = Router();
    this.initializeRoutes();
  }

  private initializeRoutes() {
    this.router.post("/events", authenticate, this.handleWebhook.bind(this));
  }

  private async handleWebhook(req: Request, res: Response) {
    try {
      if (!req.merchant) throw new Error("Merchant required");

      const signature = req.headers["x-webhook-signature"] as string;
      const timestamp = req.headers["x-webhook-timestamp"] as string;
      const merchantId = req.merchant.id;

      if (!signature || !timestamp || !merchantId) {
        return res.status(401).json({ error: "Missing webhook headers" });
      }

      const ts = Number(timestamp);
      const now = Math.floor(Date.now() / 1000);

      // Replay protection: 5 mins
      if (Math.abs(now - ts) > 300) {
        return res.status(401).json({ error: "Webhook timestamp expired" });
      }

      // Retrieve merchant secret from shards
      let merchant = null;
      for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
        const db = this.shardRouter.shards.get(i);
        if (!db) continue;

        merchant = await db.merchant.findUnique({
          where: { id: merchantId },
          select: { webhookSecret: true },
        });
        if (merchant) break;
      }

      if (!merchant || !merchant.webhookSecret) {
        return res.status(401).json({ error: "Unknown merchant" });
      }

      const secret = EncryptionService.decrypt(merchant.webhookSecret);
      const payload = JSON.stringify(req.body);

      if (!WebhookSigner.verify(payload, ts, signature, secret)) {
        return res.status(401).json({ error: "Invalid webhook signature" });
      }

      // VERIFIED: process webhook
      const event = req.body;
      Logger.info("Webhook received", { merchantId, event: event.event });
      res.json({ received: true });
    } catch (error: any) {
      Logger.error("Webhook processing failed", { error: error.message });
      res.status(400).json({ error: "Webhook processing failed" });
    }
  }
}
