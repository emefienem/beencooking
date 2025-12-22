// backend/services/merchant/src/controller/merchant.ts
import { Router, Request, Response } from "express";
// import { RedisClient } from "@shared/database/redis";
import { Logger } from "@shared/logger/logger";
import { ShardRouter } from "@shared/database/shard-router";
import { authenticate } from "@shared/middleware/auth.middleware";
import { ApiKeyService } from "../service/apikey.service";
import { MerchantService } from "../service/merchant.service";
import { ApiKeyEnvironment } from "@shared/generated/prisma";
import { environmentRouteMiddleware } from "@shared/middleware/environment.middleware";
import { EnvironmentResolver } from "@shared/domain/environment/environment.resolver";
import { MerchantMode } from "@shared/domain/environment/merchant.mode";
export class MerchantController {
  public router: Router;

  constructor(
    // private redisClient: RedisClient,
    private shardRouter: ShardRouter
  ) {
    this.router = Router();
    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    // ==================== TEST ENVIRONMENT ROUTES ====================
    this.router.patch(
      "/v1/test/update",
      authenticate,
      environmentRouteMiddleware,
      this.updateMerchant.bind(this)
    );

    this.router.post(
      "/v1/test/tier/refresh",
      authenticate,
      environmentRouteMiddleware,
      this.refreshMerchantTier.bind(this)
    );

    this.router.get(
      "/v1/test/me",
      authenticate,
      environmentRouteMiddleware,
      this.getMyMerchant.bind(this)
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
      this.createApiKey.bind(this)
    );

    this.router.get(
      "/v1/test/api-keys",
      authenticate,
      environmentRouteMiddleware,
      this.getApiKeys.bind(this)
    );

    this.router.post(
      "/v1/test/api-keys/:id/revoke",
      authenticate,
      environmentRouteMiddleware,
      this.revokeApiKey.bind(this)
    );

    // ==================== LIVE ENVIRONMENT ROUTES ====================
    this.router.patch(
      "/v1/live/update",
      authenticate,
      environmentRouteMiddleware,
      this.updateMerchant.bind(this)
    );

    this.router.post(
      "/v1/live/tier/refresh",
      authenticate,
      environmentRouteMiddleware,
      this.refreshMerchantTier.bind(this)
    );

    this.router.get(
      "/v1/live/me",
      authenticate,
      environmentRouteMiddleware,
      this.getMyMerchant.bind(this)
    );

    // this.router.get(
    //   "/v1/live/merchant/balance",
    //   authenticate,
    //   environmentRouteMiddleware,
    //   this.getBalance.bind(this)
    // );

    this.router.post(
      "/v1/live/api-keys",
      authenticate,
      environmentRouteMiddleware,
      this.createApiKey.bind(this)
    );

    this.router.get(
      "/v1/live/api-keys",
      authenticate,
      environmentRouteMiddleware,
      this.getApiKeys.bind(this)
    );

    this.router.post(
      "/v1/live/api-keys/:id/revoke",
      authenticate,
      environmentRouteMiddleware,
      this.revokeApiKey.bind(this)
    );
    // this.router.patch("/update", authenticate, this.updateMerchant.bind(this));

    // this.router.post(
    //   "/tier/refresh",
    //   authenticate,
    //   this.refreshMerchantTier.bind(this)
    // );
    // this.router.get("/me", authenticate, this.getMyMerchant.bind(this));

    // this.router.get("/balance", authenticate, this.getBalance.bind(this));

    // this.router.post("/api-keys", authenticate, this.createApiKey.bind(this));

    // this.router.get("/api-keys", authenticate, this.getApiKeys.bind(this));

    // this.router.get(
    //   "/api-keys/:id/revoke",
    //   authenticate,
    //   this.revokeApiKey.bind(this)
    // );
  }

  /** GET /v1/{env}/merchant/me */
  private async getMyMerchant(req: Request, res: Response) {
    const pathEnv = req.pathEnvironment;
    try {
      const userId = req.user?.userId!;
      const merchantId = req.merchant?.id;

      const merchant = await this.shardRouter.executeOnShard(
        userId,
        async (db) => {
          return db.merchant.findUnique({
            where: { id: merchantId },
            select: {
              id: true,
              businessName: true,
              businessEmail: true,
              testBalance: true,
              liveBalance: true,
              isVerified: true,
              isSuspended: true,
              createdAt: true,
              kycStatus: true,
            },
          });
        }
      );

      if (!merchant)
        return res.status(404).json({ message: "Merchant not found" });

      // Pick balance based on environment
      const balance =
        pathEnv === "live" ? merchant.liveBalance : merchant.testBalance;

      res.json({
        id: merchant.id,
        businessName: merchant.businessName,
        businessEmail: merchant.businessEmail,
        balance,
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

  // /** GET /v1/{env}/merchant/balance */
  // private async getBalance(req: Request, res: Response) {
  //   const pathEnv = req.pathEnvironment;
  //   try {
  //     const merchantId = req.merchant?.id;
  //     const userId = req.user?.userId!;

  //     if (!merchantId) {
  //       return res.status(403).json({ error: "Merchant access required" });
  //     }

  //     const merchant = await this.shardRouter.executeOnShard(
  //       userId,
  //       async (db) => {
  //         return db.merchant.findUnique({
  //           where: { id: merchantId },
  //           select: {
  //             balance: true,
  //             currency: true,
  //           },
  //         });
  //       }
  //     );

  //     if (!merchant) {
  //       return res.status(404).json({ error: "Merchant not found" });
  //     }

  //     res.json({
  //       balance: merchant.balance,
  //       currency: merchant.currency,
  //       environment: pathEnv,
  //     });
  //   } catch (error: any) {
  //     Logger.error("Failed to fetch merchant balance", {
  //       error,
  //       environment: pathEnv,
  //     });
  //     res.status(400).json({ error: error.message });
  //   }
  // }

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
        req.body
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
        environment
      );

      // a message if a live key was automatically revoked
      let message = result.message;
      if (environment === ApiKeyEnvironment.LIVE) {
        const liveKeys = await ApiKeyService.listKeys(merchantId, userId);
        const activeLiveKeys = liveKeys.filter(
          (k) => k.environment === ApiKeyEnvironment.LIVE && !k.isRevoked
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
}
