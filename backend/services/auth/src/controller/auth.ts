// backend/services/auth/src/controller/auth.ts
import { Router, Request, Response } from "express";
import { KafkaProducer } from "../kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { AuthService } from "../service/auth.service";
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
} from "../validation/auth.schema";
import { validate } from "@shared/validation/validate";
import { Logger } from "@shared/logger/logger";
import { ShardRouter } from "@shared/database/shard-router";
import { getDeviceFingerprintFromHeaders } from "@shared/utils/helper";
import { authenticate } from "../http/middleware";

export class AuthController {
  public router: Router;
  private authService: AuthService;

  constructor(
    private kafkaProducer: KafkaProducer,
    private redisClient: RedisClient,
    private shardRouter: ShardRouter,
  ) {
    this.router = Router();
    this.authService = new AuthService(kafkaProducer, redisClient, shardRouter);
    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    this.router.post("/demo", this.enterDemo.bind(this));
    this.router.post(
      "/register",
      validate(registerSchema),
      this.register.bind(this),
    );
    this.router.post("/login", validate(loginSchema), this.login.bind(this));
    this.router.post("/logout", this.logout.bind(this));
    this.router.post(
      "/refresh",
      validate(refreshTokenSchema),
      this.refresh.bind(this),
    );
    this.router.post("/password-reset", this.requestPasswordReset.bind(this));
    this.router.post(
      "/password-reset/confirm",
      this.confirmPasswordReset.bind(this),
    );
    this.router.post("/2fa/setup", authenticate, this.setup2FA.bind(this));
    this.router.post("/2fa/enable", authenticate, this.enable2FA.bind(this));
    this.router.post("/2fa/disable", authenticate, this.disable2FA.bind(this));
  }

  private async enterDemo(req: Request, res: Response) {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();
    const ipAddress =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
      req.socket.remoteAddress ||
      "";
    const userAgent = req.headers["user-agent"];
    try {
      const result = await this.authService.enterDemo(
        correlationId,
        ipAddress,
        userAgent,
      );

      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(500).json({
        message: "Unable to start demo",
      });
    }
  }

  private async register(req: Request, res: Response): Promise<void> {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();

    try {
      const result = await this.authService.register(req.body, correlationId);

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      Logger.error("Registration failed", { error, correlationId });
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async login(req: Request, res: Response): Promise<void> {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();

    try {
      const rateKey = `rate:login:${req.ip}`;
      const allowed = await this.redisClient.checkRateLimit(rateKey, 5, 900); // 5 attempts per 15 min

      if (!allowed) {
        res.status(429).json({
          success: false,
          error: "Too many login attempts",
        });
        return;
      }

      const ipAddress =
        (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
        req.socket.remoteAddress ||
        "";
      const deviceFingerprint = getDeviceFingerprintFromHeaders(req);
      const userAgent = req.headers["user-agent"];

      const result = await this.authService.login(
        {
          ...req.body,
          deviceFingerprint,
        },
        correlationId,
        ipAddress,
        userAgent,
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      Logger.error("Login failed", { error, correlationId });
      res.status(401).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async logout(req: Request, res: Response): Promise<void> {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();

    try {
      await this.authService.logout(req.body.refreshToken, correlationId);

      res.json({
        success: true,
        message: "Logged out successfully",
      });
    } catch (error: any) {
      Logger.error("Logout failed", { error, correlationId });
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async refresh(req: Request, res: Response): Promise<void> {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();

    try {
      const result = await this.authService.refreshToken(
        req.body.refreshToken,
        correlationId,
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      Logger.error("Token refresh failed", { error, correlationId });
      res.status(401).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async requestPasswordReset(
    req: Request,
    res: Response,
  ): Promise<void> {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();

    try {
      const result = await this.authService.requestPasswordReset(
        req.body.email,
        correlationId,
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      Logger.error("Password reset request failed", { error, correlationId });
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async confirmPasswordReset(
    req: Request,
    res: Response,
  ): Promise<void> {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();

    try {
      const { token, newPassword } = req.body;
      const result = await this.authService.resetPassword(
        token,
        newPassword,
        correlationId,
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      Logger.error("Password reset confirmation failed", {
        error,
        correlationId,
      });
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async setup2FA(req: Request, res: Response): Promise<void> {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();

    try {
      const result = await this.authService.setup2FA(
        req.body.userId,
        correlationId,
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      Logger.error("2FA setup failed", { error, correlationId });
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async enable2FA(req: Request, res: Response): Promise<void> {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();

    try {
      const { userId, token } = req.body;
      const result = await this.authService.enable2FA(
        userId,
        token,
        correlationId,
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      Logger.error("2FA enable failed", { error, correlationId });
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }

  private async disable2FA(req: Request, res: Response): Promise<void> {
    const correlationId =
      (req.headers["x-correlation-id"] as string) || crypto.randomUUID();

    try {
      const { userId, token } = req.body;
      const result = await this.authService.disable2FA(
        userId,
        token,
        correlationId,
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      Logger.error("2FA disable failed", { error, correlationId });
      res.status(400).json({
        success: false,
        error: error.message,
      });
    }
  }
}
