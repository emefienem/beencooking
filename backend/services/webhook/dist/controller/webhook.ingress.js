"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookIngressController = void 0;
// backend/services/webhook/src/controller/webhook.ingress.controller.ts
const express_1 = require("express");
class WebhookIngressController {
    constructor() {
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
    }
}
exports.WebhookIngressController = WebhookIngressController;
