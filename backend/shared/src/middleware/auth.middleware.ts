import { Request, Response, NextFunction } from "express";
import { ApiKeyVerifier, TokenVerifier } from "../auth/auth-ports";
import { Logger, SecurityLogger } from "../logger/logger";
import { ShardRouter } from "../database/shard-router";

export function createAuthMiddleware(
  apiKeyVerifier: ApiKeyVerifier,
  tokenVerifier: TokenVerifier
) {
  return async function authenticate(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        return res.status(401).json({ error: "Missing authorization" });
      }

      // ---- API KEY ----
      let apiKey: string | null = null;

      if (authHeader.startsWith("Bearer sk_")) {
        apiKey = authHeader.slice(7);
      } else if (authHeader.startsWith("sk_")) {
        apiKey = authHeader;
      }

      if (apiKey) {
        const keyData = await apiKeyVerifier.verify(apiKey);
        if (!keyData) {
          SecurityLogger.unauthorizedAccess(
            req.ip ?? "unknown",
            "Invalid API key"
          );
          return res.status(401).json({ error: "Invalid API key" });
        }

        req.user = {
          userId: keyData.userId,
          email: keyData.email,
          role: "MERCHANT",
        };

        req.merchant = {
          id: keyData.merchantId,
          businessName: keyData.businessName,
        } as any;

        req.environment = keyData.environment;
        return next();
      }

      // ---- JWT ----
      if (!authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Invalid authorization header" });
      }

      const token = authHeader.slice(7);
      const payload = tokenVerifier.verifyAccessToken(token);

      req.user = payload;

      if (payload.role === "MERCHANT") {
        const merchant = await getMerchant(payload.userId);
        if (merchant) req.merchant = merchant;
        // req.merchant = await getMerchant(payload.userId);
      }

      if (payload.role === "CUSTOMER") {
        const customer = await getCustomer(payload.userId);
        if (customer) req.customer = customer;
      }

      next();
    } catch (err: any) {
      Logger.error("Authentication failed", { error: err.message });
      return res.status(401).json({ error: "Invalid token" });
    }
  };
}

// helpers
async function getMerchant(userId: string) {
  const router = new ShardRouter();
  return router.executeScoped(userId, (db) =>
    db.merchant.findUnique({ where: { userId } })
  );
}

async function getCustomer(userId: string) {
  const router = new ShardRouter();
  return router.executeScoped(userId, (db) =>
    db.customer.findUnique({ where: { userId } })
  );
}
