// // backend/shared/src/middleware/auth.middleware.ts
// import { Request, Response, NextFunction } from "express";
// import { ApiKeyService } from "../../../services/merchant/src/service/apikey.service";
// import { AuthService } from "../../../services/auth/src/service/auth.service";
// import { Logger, SecurityLogger } from "@shared/logger/logger";
// import { ShardRouter } from "@shared/database/shard-router";

// /**
//  * Unified authenticate middleware
//  * Supports:
//  * 1. API Key (merchant) -> sets req.merchant + req.environment
//  * 2. JWT Token (merchant/customer) -> sets req.user + req.merchant/req.customer
//  */
// export async function authenticate(
//   req: Request,
//   res: Response,
//   next: NextFunction
// ) {
//   try {
//     const authHeader = req.headers.authorization;
//     if (!authHeader) {
//       return res.status(401).json({
//         error: "Missing authorization",
//         message: "Provide API key or Bearer token",
//       });
//     }

//     // --------- API KEY AUTH ---------
//     let apiKey: string | null = null;

//     if (authHeader.startsWith("Bearer sk_")) {
//       apiKey = authHeader.slice(7);
//     } else if (authHeader.startsWith("sk_")) {
//       apiKey = authHeader;
//     }

//     if (apiKey) {
//       const keyData = await ApiKeyService.verify(apiKey);
//       if (!keyData) {
//         SecurityLogger.unauthorizedAccess(
//           req.ip ?? "unknown",
//           "Invalid API key"
//         );
//         return res.status(401).json({ error: "Invalid API key" });
//       }

//       req.user = {
//         userId: keyData.userId,
//         email: keyData.email,
//         role: "MERCHANT",
//       };

//       req.merchant = {
//         id: keyData.merchantId,
//         businessName: keyData.businessName,
//       } as any;

//       req.environment = keyData.environment; // TEST | LIVE
//       return next();
//     }

//     // --------- BEARER TOKEN ---------
//     if (!authHeader.startsWith("Bearer ")) {
//       return res.status(401).json({ error: "Invalid authorization header" });
//     }

//     const token = authHeader.slice(7);
//     const payload = AuthService.verifyAccessToken(token);

//     req.user = payload;

//     //lLoad merchant/customer if needed
//     if (payload.role === "MERCHANT") {
//       // Load merchant from shard
//       const merchant = await getMerchant(payload.userId);
//       if (merchant) req.merchant = merchant;
//     } else if (payload.role === "CUSTOMER") {
//       const customer = await getCustomer(payload.userId);
//       if (customer) req.customer = customer;
//     }

//     next();
//   } catch (err: any) {
//     Logger.error("Authentication failed", { error: err.message });
//     return res.status(401).json({ error: "Invalid or expired token" });
//   }
// }

// // helpers for shard loading
// async function getMerchant(userId: string) {
//   const router = new ShardRouter();
//   return router.executeScoped(userId, async (db) => {
//     return db.merchant.findUnique({ where: { userId } });
//   });
// }

// async function getCustomer(userId: string) {
//   const router = new ShardRouter();
//   return router.executeScoped(userId, async (db) => {
//     return db.customer.findUnique({ where: { userId } });
//   });
// }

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
