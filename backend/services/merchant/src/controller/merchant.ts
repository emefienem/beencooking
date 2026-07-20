// backend/services/merchant/src/controller/merchant.ts
import { Router, Request, Response } from "express";
import { RedisClient } from "@shared/database/redis";
import { Logger } from "@shared/logger/logger";
import { ShardRouter } from "@shared/database/shard-router";
import { authenticate } from "../http/middleware";
import { MerchantService } from "../service/merchant.service";
import { ApiKeyEnvironment, Environment } from "@shared/generated/prisma";
import { environmentRouteMiddleware } from "@shared/middleware/environment.middleware";
import { EnvironmentResolver } from "@shared/domain/environment/environment.resolver";
import { MerchantMode } from "@shared/domain/environment/merchant.mode";
import { GlobalPrisma } from "@shared/database/global-prisma";
import {
  CountryService,
  SupportedCountry,
} from "@shared/domain/country/country.config";
import { AuditService } from "@shared/logger/audit";
import { ApiKeyService } from "@shared/domain/api-keys/apikey.service";

export class MerchantController {
  public router: Router;

  constructor(
    private redisClient: RedisClient,
    private shardRouter: ShardRouter,
    private auditService: AuditService,
  ) {
    this.router = Router();
    this.initializeRoutes();
    this.auditService = new AuditService(shardRouter);
  }

  private initializeRoutes(): void {
    // ==================== TEST ENVIRONMENT ROUTES ====================
    this.router.patch(
      "/v1/test/update",
      authenticate,
      environmentRouteMiddleware,
      this.updateMerchant.bind(this),
    );

    this.router.post(
      "/v1/test/tier/refresh",
      authenticate,
      environmentRouteMiddleware,
      this.refreshMerchantTier.bind(this),
    );

    this.router.get(
      "/v1/test/me",
      authenticate,
      environmentRouteMiddleware,
      this.getMyMerchant.bind(this),
    );

    // this.router.get(
    //   "/v1/test/merchant/balance",
    //   authenticate,
    //   environmentRouteMiddleware,
    //   this.getBalance.bind(this)
    // );

    this.router.post(
      "/v1/test/api-keys",
      authenticate,
      environmentRouteMiddleware,
      this.createApiKey.bind(this),
    );

    this.router.get(
      "/v1/test/api-keys",
      authenticate,
      environmentRouteMiddleware,
      this.getApiKeys.bind(this),
    );

    this.router.post(
      "/v1/test/api-keys/:id/revoke",
      authenticate,
      environmentRouteMiddleware,
      this.revokeApiKey.bind(this),
    );

    this.router.get(
      "/v1/test/audit-logs",
      authenticate,
      environmentRouteMiddleware,
      this.getMyAuditLogs.bind(this),
    );

    // ==================== LIVE ENVIRONMENT ROUTES ====================
    this.router.patch(
      "/v1/live/update",
      authenticate,
      environmentRouteMiddleware,
      this.updateMerchant.bind(this),
    );

    this.router.post(
      "/v1/live/tier/refresh",
      authenticate,
      environmentRouteMiddleware,
      this.refreshMerchantTier.bind(this),
    );

    this.router.get(
      "/v1/live/me",
      authenticate,
      environmentRouteMiddleware,
      this.getMyMerchant.bind(this),
    );

    this.router.post(
      "/v1/live/api-keys",
      authenticate,
      environmentRouteMiddleware,
      this.createApiKey.bind(this),
    );

    this.router.get(
      "/v1/live/api-keys",
      authenticate,
      environmentRouteMiddleware,
      this.getApiKeys.bind(this),
    );

    this.router.post(
      "/v1/live/api-keys/:id/revoke",
      authenticate,
      environmentRouteMiddleware,
      this.revokeApiKey.bind(this),
    );

    this.router.get(
      "/v1/live/audit-logs",
      authenticate,
      environmentRouteMiddleware,
      this.getMyAuditLogs.bind(this),
    );

    this.router.get("/countries", this.getActiveCountries.bind(this));
    this.router.get("/countries/code", this.getCountryDetails.bind(this));
    this.router.post("/v1/early-access", this.submitEarlyAccess.bind(this));
  }

  /** GET /v1/{env}/merchant/me */
  private async getMyMerchant(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    try {
      const userId = req.user?.userId!;
      const merchantId = req.merchant?.id;

      // fetch merchant from sharded DB
      const merchant = await this.shardRouter.executeScoped(
        userId,
        async (db) => {
          return db.merchant.findUnique({
            where: { id: merchantId },
            select: {
              id: true,
              userId: true,
              businessName: true,
              businessEmail: true,
              testBalance: true,
              liveBalance: true,
              testCurrency: true,
              liveCurrency: true,
              isVerified: true,
              isSuspended: true,
              kycStatus: true,
              createdAt: true,
            },
          });
        },
      );

      if (!merchant) {
        return res.status(404).json({ message: "Merchant not found" });
      }

      // fetch email from global user
      const globalUser = await GlobalPrisma.globalUser.findUnique({
        where: { id: userId },
        select: { email: true },
      });

      if (!globalUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // determine environment and balance
      const balance =
        pathEnv === "live" ? merchant.liveBalance : merchant.testBalance;

      const currency =
        pathEnv === "live" ? merchant.liveCurrency : merchant.testCurrency;
      res.json({
        id: merchant.id,
        email: globalUser.email,
        businessName: merchant.businessName,
        businessEmail: merchant.businessEmail,
        balance,
        currency,
        environment: pathEnv,
        createdAt: merchant.createdAt,
        canUseLive:
          merchant.isVerified &&
          merchant.kycStatus === "APPROVED" &&
          EnvironmentResolver.resolve(merchant) !== MerchantMode.SUSPENDED,
      });
    } catch (error: any) {
      Logger.error("Failed to fetch merchant", { error, environment: pathEnv });
      res.status(400).json({ error: error.message });
    }
  }

  private async getActiveCountries(req: Request, res: Response) {
    try {
      const countries = CountryService.getActiveCountries();

      res.json({
        countries: countries.map((c) => ({
          code: c.code,
          name: c.name,
          currency: c.currency,
          currencySymbol: CountryService.getCurrencySymbol(c.currency),
          flag: c.flagEmoji,
          region: c.region,
        })),
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /api/countries/:code
   * Get details for a specific country
   */
  private async getCountryDetails(req: Request, res: Response) {
    try {
      const { code } = req.params;
      const config = CountryService.getCountryConfig(code as SupportedCountry);

      if (!config.isActive) {
        return res.status(400).json({
          error: `${config.name} is coming soon!`,
          region: config.region,
          comingSoon: true,
        });
      }

      res.json({
        code: config.code,
        name: config.name,
        currency: config.currency,
        currencySymbol: CountryService.getCurrencySymbol(config.currency),
        flag: config.flagEmoji,
        phonePrefix: config.phonePrefix,
        paymentMethods: config.paymentMethods,
        kycRequired: config.kycRequired,
        taxRate: config.taxRate,
      });
    } catch (error: any) {
      res.status(404).json({ error: "Country not found" });
    }
  }

  /** PATCH /v1/{env}/merchant/update */
  private async updateMerchant(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    try {
      const merchantId = req.merchant?.id;
      const userId = req.user?.userId!;

      if (!merchantId)
        return res.status(403).json({ error: "Merchant access required" });

      const updated = await MerchantService.updateMerchant(
        userId,
        merchantId,
        req.body,
      );

      res.json({ ...updated, environment: pathEnv });
    } catch (error: any) {
      Logger.error("Update merchant failed", { error });
      res.status(400).json({ error: error.message });
    }
  }

  /** POST /v1/{env}/merchant/tier/refresh */
  private async refreshMerchantTier(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    try {
      const merchantId = req.merchant?.id;
      const userId = req.user?.userId!;

      if (!merchantId) {
        return res.status(403).json({ error: "Merchant access required" });
      }

      await MerchantService.updateMerchantTier(userId, merchantId);

      res.json({ status: "ok", environment: pathEnv });
    } catch (error: any) {
      Logger.error("Refresh merchant tier failed", {
        error,
        environment: pathEnv,
      });
      res.status(400).json({ error: error.message });
    }
  }

  /** POST /v1/{env}/merchant/api-keys */
  private async createApiKey(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    try {
      const merchantId = req.merchant?.id;
      const userId = req.user?.userId;
      if (!merchantId || !userId)
        return res.status(403).json({ error: "Merchant access required" });

      const { name, environment } = req.body;

      if (!name || !environment) {
        return res.status(400).json({
          error: "name and environment are required",
        });
      }

      if (
        environment !== ApiKeyEnvironment.TEST &&
        environment !== ApiKeyEnvironment.LIVE
      ) {
        return res.status(400).json({
          error: "Invalid environment",
        });
      }

      const result = await ApiKeyService.createUserKey(
        merchantId,
        userId,
        name,
        environment,
      );

      // a message if a live key was automatically revoked
      let message = result.message;
      if (environment === ApiKeyEnvironment.LIVE) {
        const liveKeys = await ApiKeyService.listKeys(merchantId, userId);
        const activeLiveKeys = liveKeys.filter(
          (k) => k.environment === ApiKeyEnvironment.LIVE && !k.isRevoked,
        );
        if (activeLiveKeys.length > 5) {
          message +=
            " Note: The oldest live key was automatically revoked to enforce the 5-key limit.";
        }
      }

      return res.status(201).json({ ...result, message, environment: pathEnv });
    } catch (error: any) {
      Logger.error("Failed to create API key", {
        error: error.message,
        environment: pathEnv,
      });
      return res.status(400).json({ error: error.message });
    }
  }

  /**
   * GET /v1/{env}/merchant/api-keys
   * returns metadata only (NO raw keys)
   */
  private async getApiKeys(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    try {
      const merchantId = req.merchant?.id;
      const userId = req.user?.userId;
      if (!merchantId || !userId) {
        return res.status(403).json({ error: "Merchant access required" });
      }

      const keys = await ApiKeyService.listKeys(userId, merchantId);

      return res.json({ keys, environment: pathEnv });
    } catch (error: any) {
      Logger.error("Failed to fetch API keys", {
        error: error.message,
        environment: pathEnv,
      });
      return res.status(400).json({ error: error.message });
    }
  }

  /** POST /v1/{env}/merchant/api-keys/:id/revoke */
  private async revokeApiKey(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    try {
      const userId = req.user?.userId;
      const { id } = req.params;

      if (!userId) {
        return res.status(403).json({ error: "Merchant access required" });
      }

      await ApiKeyService.revokeKey(userId, id);

      return res.json({ success: true, environment: pathEnv });
    } catch (error: any) {
      Logger.error("Failed to revoke API key", {
        error: error.message,
        environment: pathEnv,
      });
      return res.status(400).json({ error: error.message });
    }
  }

  private async getMyAuditLogs(req: Request, res: Response) {
    try {
      const merchantId = req.merchant?.id;

      if (!merchantId)
        return res.status(403).json({ error: "Merchant context required" });

      const environment =
        req.pathEnvironment === "live" ? Environment.LIVE : Environment.TEST;

      const limit = Number(req.query.limit ?? 50);

      const logs = await this.auditService.getMerchantLogs(
        merchantId,
        environment,
        limit,
      );

      res.json({
        success: true,
        data: logs,
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err.message,
      });
    }
  }

  private async submitEarlyAccess(req: Request, res: Response) {
    try {
      const {
        email,
        companyName,
        role,
        industry,
        country,
        currentPaymentProvider,
        biggestPaymentChallenge,
        monthlyPaymentVolume,
        message,
      } = req.body;

      // Validation
      if (!email || !role || !country || !biggestPaymentChallenge) {
        return res.status(400).json({
          error: "Please fill in all required fields.",
        });
      }

      if (
        (role === "Merchant" || role === "Founder") &&
        (!companyName || !industry)
      ) {
        return res.status(400).json({
          error: "Company name and industry are required.",
        });
      }

      // Email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({
          error: "Invalid email address",
        });
      }

      // Check for duplicate (prevent spam)
      const existing = await GlobalPrisma.earlyAccessRequest.findFirst({
        where: {
          email: email.toLowerCase(),
          createdAt: {
            gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
          },
        },
      });

      if (existing) {
        return res.status(429).json({
          error: "You've already submitted a request recently",
        });
      }

      // Create early access request
      const request = await GlobalPrisma.earlyAccessRequest.create({
        data: {
          email: email.toLowerCase(),
          companyName,
          role,
          industry,
          country,
          currentPaymentProvider,
          biggestPaymentChallenge,
          monthlyPaymentVolume,
          message: message || null,
        },
      });

      Logger.info("Early access request created", {
        id: request.id,
        email: request.email,
        companyName: request.companyName,
        role: request.role,
        industry: request.industry,
        country: request.country,
      });

      res.status(201).json({
        success: true,
        message: "Thank you for your interest! We'll be in touch soon.",
      });
    } catch (error: any) {
      Logger.error("Failed to create early access request", { error });
      res.status(500).json({
        error: "Failed to submit request. Please try again.",
      });
    }
  }
}
