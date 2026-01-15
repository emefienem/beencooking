"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookIngressController = void 0;
// backend/services/webhook/src/controller/webhook.ingress.controller.ts
const express_1 = require("express");
const webhook_service_1 = require("@shared/domain/webhook/webhook.service");
class WebhookIngressController {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
        this.router = (0, express_1.Router)();
        this.initializeRoutes();
    }
    initializeRoutes() {
        // TESTING webhook endpoint
        this.router.post("/ebinum", async (req, res) => {
            try {
                console.log("Webhook received!");
                console.log("Headers:", req.headers);
                console.log("Body:", req.body);
                res.status(200).json({ received: true });
            }
            catch (error) {
                console.error("Webhook handler error:", error);
                res.status(500).json({ error: "Webhook handler failed" });
            }
        });
        // PRODUCTION webhook endpoint
        this.router.post("/events", this.handleWebhook.bind(this));
    }
    // private async handleWebhook(req: Request, res: Response) {
    //   try {
    //     const signature = req.headers["x-webhook-signature"] as string;
    //     const timestamp = req.headers["x-webhook-timestamp"] as string;
    //     if (!signature || !timestamp) {
    //       return res.status(401).json({ error: "Missing webhook headers" });
    //     }
    //     const ts = Number(timestamp);
    //     const now = Math.floor(Date.now() / 1000);
    //     if (Math.abs(now - ts) > 300) {
    //       return res.status(401).json({ error: "Webhook timestamp expired" });
    //     }
    //     const payload = JSON.stringify(req.body);
    //     // const payload = (req as any).rawBody;
    //     const event = req.body;
    //     if (!event.id || !event.event) {
    //       return res.status(400).json({ error: "Invalid webhook payload" });
    //     }
    //     // Efficient merchant lookup using indexed secret
    //     const result = await this.shardRouter.executeGlobal(async (db) => {
    //       const merchant = await db.merchant.findFirst({
    //         where: {
    //           OR: [
    //             { webhookSecretTest: { not: null } },
    //             { webhookSecretLive: { not: null } },
    //           ],
    //         },
    //         select: {
    //           id: true,
    //           userId: true,
    //           webhookSecretTest: true,
    //           webhookSecretLive: true,
    //         },
    //       });
    //       if (!merchant) return null;
    //       const testSecret = merchant.webhookSecretTest
    //         ? EncryptionService.decrypt(merchant.webhookSecretTest)
    //         : null;
    //       const liveSecret = merchant.webhookSecretLive
    //         ? EncryptionService.decrypt(merchant.webhookSecretLive)
    //         : null;
    //       if (
    //         testSecret &&
    //         WebhookSigner.verify(payload, ts, signature, testSecret)
    //       )
    //         return { merchant, environment: "TEST" as Environment };
    //       if (
    //         liveSecret &&
    //         WebhookSigner.verify(payload, ts, signature, liveSecret)
    //       )
    //         return { merchant, environment: "LIVE" as Environment };
    //       return null;
    //     });
    //     if (!result) {
    //       return res.status(401).json({ error: "Invalid webhook signature" });
    //     }
    //     const { merchant, environment } = result;
    //     // idempotency check
    //     const exists = await this.shardRouter.executeScoped(
    //       merchant.userId,
    //       async (db) =>
    //         db.webhook.findFirst({
    //           where: {
    //             merchantId: merchant.id,
    //             event: event.event,
    //             payload: { path: ["id"], equals: event.id },
    //           },
    //         })
    //     );
    //     if (exists) return res.json({ received: true });
    //     // persist inbound webhook
    //     await this.shardRouter.executeScoped(merchant.userId, async (db) =>
    //       db.webhook.create({
    //         data: {
    //           merchantId: merchant.id,
    //           event: event.event,
    //           environment,
    //           payload: event,
    //           status: WebhookStatus.SUCCEEDED,
    //           attempts: 1,
    //           succeededAt: new Date(),
    //         },
    //       })
    //     );
    //     // Dispatch internal handlers
    //     // await WebhookService.dispatchInternal?.(event, merchant.id, environment);
    //     Logger.info("Webhook received", {
    //       merchantId: merchant.id,
    //       environment,
    //       event: event.event,
    //     });
    //     return res.json({ received: true });
    //   } catch (error: any) {
    //     Logger.error("Webhook processing failed", { error: error.message });
    //     return res.status(400).json({ error: "Webhook processing failed" });
    //   }
    // }
    async handleWebhook(req, res) {
        try {
            await webhook_service_1.WebhookService.handleInboundWebhook({
                headers: req.headers,
                body: req.body,
                rawBody: req.rawBody,
            });
            return res.json({ received: true });
        }
        catch (error) {
            return res.status(401).json({ error: error.message });
        }
    }
}
exports.WebhookIngressController = WebhookIngressController;
