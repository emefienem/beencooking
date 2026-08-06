// backend/services/webhook/src/controller/webhook.ingress.controller.ts
import { Router } from "express";

export class WebhookIngressController {
  public router: Router;

  constructor() {
    this.router = Router();
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // TESTING webhook endpoint
    this.router.post("/ebinum", async (req, res) => {
      try {
        console.log("Webhook received!");
        console.log("Headers:", req.headers);
        console.log("Body:", req.body);

        res.status(200).json({ received: true });
      } catch (error) {
        console.error("Webhook handler error:", error);
        res.status(500).json({ error: "Webhook handler failed" });
      }
    });
  }
}
