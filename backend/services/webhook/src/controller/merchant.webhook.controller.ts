// backend/services/webhook/src/controller/merchant.webhook.controller.ts
import { Router, Request, Response } from "express";
import { authenticate } from "@shared/middleware/auth.middleware";
import { WebhookConfigService } from "../service/webhook.config.service";
import { WebhookService } from "../service/webhook.service";
import { Logger } from "@shared/logger/logger";
import { ShardRouter } from "@shared/database/shard-router";
import { environmentRouteMiddleware } from "@shared/middleware/environment.middleware";

export class MerchantWebhookController {
  public router: Router;
  private webhookService: WebhookService;

  constructor(
    private readonly webhookConfigService: WebhookConfigService,
    private shardRouter: ShardRouter
  ) {
    this.router = Router();
    this.initializeRoutes();
    this.webhookService = new WebhookService(shardRouter);
  }

  private initializeRoutes() {
    // ==================== TEST ENVIRONMENT ROUTES ====================
    this.router.post(
      "/v1/test/webhooks/configure",
      authenticate,
      environmentRouteMiddleware,
      this.configureWebhook.bind(this)
    );

    this.router.post(
      "/v1/test/webhooks/verify",
      authenticate,
      environmentRouteMiddleware,
      this.verifyWebhook.bind(this)
    );

    this.router.post(
      "/v1/test/webhooks/rotate-secret",
      authenticate,
      environmentRouteMiddleware,
      this.rotateSecret.bind(this)
    );

    this.router.get(
      "/v1/test/webhooks/deliveries",
      authenticate,
      environmentRouteMiddleware,
      this.listWebhooks.bind(this)
    );

    this.router.get(
      "/v1/test/webhooks/deliveries/:id",
      authenticate,
      environmentRouteMiddleware,
      this.getWebhook.bind(this)
    );

    this.router.post(
      "/v1/test/webhooks/deliveries/:id/retry",
      authenticate,
      environmentRouteMiddleware,
      this.retryWebhook.bind(this)
    );

    // ==================== LIVE ENVIRONMENT ROUTES ====================
    this.router.post(
      "/v1/live/webhooks/configure",
      authenticate,
      environmentRouteMiddleware,
      this.configureWebhook.bind(this)
    );

    this.router.post(
      "/v1/live/webhooks/verify",
      authenticate,
      environmentRouteMiddleware,
      this.verifyWebhook.bind(this)
    );

    this.router.post(
      "/v1/live/webhooks/rotate-secret",
      authenticate,
      environmentRouteMiddleware,
      this.rotateSecret.bind(this)
    );

    this.router.get(
      "/v1/live/webhooks/deliveries",
      authenticate,
      environmentRouteMiddleware,
      this.listWebhooks.bind(this)
    );

    this.router.get(
      "/v1/live/webhooks/deliveries/:id",
      authenticate,
      environmentRouteMiddleware,
      this.getWebhook.bind(this)
    );

    this.router.post(
      "/v1/live/webhooks/deliveries/:id/retry",
      authenticate,
      environmentRouteMiddleware,
      this.retryWebhook.bind(this)
    );
    // this.router.post(
    //   "/configure",
    //   authenticate,
    //   this.configureWebhook.bind(this)
    // );

    // this.router.post("/verify", authenticate, this.verifyWebhook.bind(this));

    // this.router.post(
    //   "/rotate-secret",
    //   authenticate,
    //   this.rotateSecret.bind(this)
    // );

    // this.router.get("/deliveries", authenticate, this.listWebhooks.bind(this));

    // this.router.get(
    //   "/deliveries/:id",
    //   authenticate,
    //   this.getWebhook.bind(this)
    // );

    // this.router.post(
    //   "/deliveries/:id/retry",
    //   authenticate,
    //   this.retryWebhook.bind(this)
    // );
  }

  private async configureWebhook(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const { url, events } = req.body;
    const pathEnv = req.pathEnvironment;

    if (!url || !Array.isArray(events)) {
      return res.status(400).json({ error: "url and events are required" });
    }

    const result = await this.webhookConfigService.configureWebhook(
      req.merchant.id,
      req.user.userId,
      url,
      events
    );

    res.status(201).json({
      success: true,
      environment: pathEnv,
      data: result,
    });
  }

  private async rotateSecret(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }
    const pathEnv = req.pathEnvironment;

    const result = await this.webhookConfigService.rotateSecret(
      req.merchant.id,
      req.user.userId
    );

    res.json({
      success: true,
      environment: pathEnv,
      data: result,
    });
  }

  private async verifyWebhook(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const { token } = req.body;
    const pathEnv = req.pathEnvironment;
    if (!token) return res.status(400).json({ error: "Token required" });

    try {
      const result = await this.webhookConfigService.verifyWebhook(
        req.merchant.id,
        req.user.userId,
        token
      );
      res.json({ success: true, environment: pathEnv, data: result });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async listWebhooks(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const limit = Number(req.query.limit || 50);
    const pathEnv = req.pathEnvironment;

    const webhooks = await WebhookService.getMerchantWebhooks(
      req.merchant.id,
      req.user.userId,
      limit
    );

    res.json({
      success: true,
      environment: pathEnv,
      data: webhooks,
    });
  }

  private async getWebhook(req: Request, res: Response) {
    if (!req.user) {
      return res.status(403).json({ error: "Unauthorized" });
    }
    const pathEnv = req.pathEnvironment;

    const webhook = await WebhookService.getWebhookStatus(
      req.params.id,
      req.user.userId
    );

    if (!webhook) {
      return res.status(404).json({ error: "Webhook not found" });
    }

    res.json({
      success: true,
      environment: pathEnv,
      data: webhook,
    });
  }

  private async retryWebhook(req: Request, res: Response) {
    if (!req.user) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    const pathEnv = req.pathEnvironment;

    await WebhookService.retryWebhook(req.params.id, req.user.userId);

    res.json({
      success: true,
      environment: pathEnv,
      message: "Webhook retry initiated",
    });
  }
}
