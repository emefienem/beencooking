// backend/services/webhook/src/controller/merchant.webhook.controller.ts
import { Router, Request, Response } from "express";
import { authenticate } from "../http/middleware";
import { WebhookConfigService } from "../service/webhook.config.service";
import { ShardRouter } from "@shared/database/shard-router";
import { environmentRouteMiddleware } from "@shared/middleware/environment.middleware";
import { RedisClient } from "@shared/database/redis";
import { WebhookService } from "../service/webhook.service";

export class WebhookController {
  public router: Router;
  constructor(
    private readonly webhookConfigService: WebhookConfigService,
    private shardRouter: ShardRouter,
    private redisClient: RedisClient,
    private webhookService: WebhookService,
  ) {
    this.router = Router();
    this.initializeRoutes();
  }

  private initializeRoutes() {
    // ==================== TEST ENVIRONMENT ROUTES ====================
    this.router.post(
      "/v1/test/configure",
      authenticate,
      environmentRouteMiddleware,
      this.configureWebhook.bind(this),
    );

    this.router.post(
      "/v1/test/verify",
      authenticate,
      environmentRouteMiddleware,
      this.verifyWebhook.bind(this),
    );

    this.router.get(
      "/v1/test/config",
      authenticate,
      environmentRouteMiddleware,
      this.getConfig.bind(this),
    );

    this.router.post(
      "/v1/test/rotate-secret",
      authenticate,
      environmentRouteMiddleware,
      this.rotateSecret.bind(this),
    );

    this.router.get(
      "/v1/test/deliveries",
      authenticate,
      environmentRouteMiddleware,
      this.listWebhooks.bind(this),
    );

    this.router.get(
      "/v1/test/deliveries/:id",
      authenticate,
      environmentRouteMiddleware,
      this.getWebhook.bind(this),
    );

    this.router.post(
      "/v1/test/deliveries/:id/retry",
      authenticate,
      environmentRouteMiddleware,
      this.retryWebhook.bind(this),
    );

    // ==================== LIVE ENVIRONMENT ROUTES ====================
    this.router.post(
      "/v1/live/configure",
      authenticate,
      environmentRouteMiddleware,
      this.configureWebhook.bind(this),
    );

    this.router.post(
      "/v1/live/verify",
      authenticate,
      environmentRouteMiddleware,
      this.verifyWebhook.bind(this),
    );

    this.router.get(
      "/v1/live/config",
      authenticate,
      environmentRouteMiddleware,
      this.getConfig.bind(this),
    );

    this.router.post(
      "/v1/live/rotate-secret",
      authenticate,
      environmentRouteMiddleware,
      this.rotateSecret.bind(this),
    );

    this.router.get(
      "/v1/live/deliveries",
      authenticate,
      environmentRouteMiddleware,
      this.listWebhooks.bind(this),
    );

    this.router.get(
      "/v1/live/deliveries/:id",
      authenticate,
      environmentRouteMiddleware,
      this.getWebhook.bind(this),
    );

    this.router.post(
      "/v1/live/deliveries/:id/retry",
      authenticate,
      environmentRouteMiddleware,
      this.retryWebhook.bind(this),
    );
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

    const environment = pathEnv.toUpperCase() === "LIVE" ? "LIVE" : "TEST";

    const result = await this.webhookConfigService.configureWebhook(
      req.merchant.id,
      req.user.userId,
      url,
      events,
      environment,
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

    const environment = pathEnv.toUpperCase() === "LIVE" ? "LIVE" : "TEST";
    const result = await this.webhookConfigService.rotateSecret(
      req.merchant.id,
      req.user.userId,
      environment,
    );

    res.json({
      success: true,
      environment: pathEnv,
      data: result,
    });
  }

  private async getConfig(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const pathEnv = req.pathEnvironment;
    const environment = pathEnv.toUpperCase() === "LIVE" ? "LIVE" : "TEST";

    try {
      const result = await this.webhookConfigService.getConfig(
        req.merchant.id,
        req.user.userId,
        environment,
      );
      res.json({ success: true, environment: pathEnv, data: result });
    } catch (error: any) {
      res.status(404).json({ error: error.message });
    }
  }

  private async verifyWebhook(req: Request, res: Response) {
    if (!req.merchant || !req.user) {
      return res.status(403).json({ error: "Merchant access required" });
    }

    const { token } = req.body;
    const pathEnv = req.pathEnvironment;
    if (!token) return res.status(400).json({ error: "Token required" });

    const environment = pathEnv.toUpperCase() === "LIVE" ? "LIVE" : "TEST";
    try {
      const result = await this.webhookConfigService.verifyWebhook(
        req.merchant.id,
        req.user.userId,
        token,
        environment,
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

    const webhooks = await this.webhookService.getMerchantWebhooks(
      req.merchant.id,
      req.user.userId,
      limit,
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

    const webhook = await this.webhookService.getWebhookStatus(
      req.params.id,
      req.user.userId,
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

    await this.webhookService.retryWebhook(req.params.id, req.user.userId);

    res.json({
      success: true,
      environment: pathEnv,
      message: "Webhook retry initiated",
    });
  }
}
