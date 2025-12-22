// // backend/shared/src/middleware/auth.middleware.ts
// import { NextFunction, Request, Response } from "express";
// // import jwt from "jsonwebtoken";
// import { AuthService } from "../../../services/auth/src/service/auth.service";
// import { Logger } from "@shared/logger/logger";
// import { ShardRouter } from "@shared/database/shard-router";

// // Create a singleton ShardRouter instance
// let shardRouter: ShardRouter | null = null;

// function getShardRouter(): ShardRouter {
//   if (!shardRouter) {
//     shardRouter = new ShardRouter();
//   }
//   return shardRouter;
// }

// export async function authenticate(
//   req: Request,
//   res: Response,
//   next: NextFunction
// ) {
//   try {
//     // extract token from Authorization header
//     const authHeader = req.headers.authorization;
//     if (!authHeader || !authHeader.startsWith("Bearer ")) {
//       return res.status(401).json({ error: "No token provided" });
//     }
//     const token = authHeader.substring(7); // remove 'Bearer ' prefix

//     // verify token and extract payload
//     const payload = AuthService.verifyAccessToken(token);
//     req.user = payload;

//     Logger.info("authenticate middleware payload", { payload });

//     // Get shard router instance
//     const router = getShardRouter();

//     // load merchant or customer data based on role if needed
//     if (payload.role === "MERCHANT") {
//       const merchant = await router.executeOnShard(
//         payload.userId,
//         async (db) => {
//           return db.merchant.findUnique({
//             where: { userId: payload.userId },
//             select: {
//               id: true,
//               userId: true,
//               businessName: true,
//               businessEmail: true,
//               balance: true,
//               currency: true,
//             },
//           });
//         }
//       );

//       if (merchant) {
//         req.merchant = merchant as any;
//         Logger.info("Merchant loaded", { merchantId: merchant.id });
//       } else {
//         Logger.warn("Merchant not found for user", { userId: payload.userId });
//       }
//     } else if (payload.role === "CUSTOMER") {
//       const customer = await router.executeOnShard(
//         payload.userId,
//         async (db) => {
//           return db.customer.findUnique({
//             where: { userId: payload.userId },
//             select: {
//               id: true,
//               userId: true,
//             },
//           });
//         }
//       );
//       if (customer) {
//         req.customer = customer as any;
//         Logger.info("Customer loaded", { customerId: customer.id });
//       }
//     }
//     next();
//   } catch (error) {
//     Logger.error("Authentication failed", { error });
//     return res.status(401).json({ error: "Invalid or expired token" });
//   }
// }

// export async function optionalAuthenticate(
//   req: Request,
//   res: Response,
//   next: NextFunction
// ) {
//   const authHeader = req.headers.authorization;

//   if (!authHeader?.startsWith("Bearer ")) {
//     // No token — just continue as a guest
//     return next();
//   }

//   const token = authHeader.substring(7);

//   try {
//     const payload = AuthService.verifyAccessToken(token);
//     req.user = payload;

//     const router = getShardRouter();

//     if (payload.role === "MERCHANT") {
//       const merchant = await router.executeOnShard(
//         payload.userId,
//         async (db) => {
//           return db.merchant.findUnique({
//             where: { userId: payload.userId },
//             select: {
//               id: true,
//               userId: true,
//               // businessEmail: true,
//               businessName: true,
//               balance: true,
//               currency: true,
//             },
//           });
//         }
//       );
//       if (merchant) req.merchant = merchant as any;
//     } else if (payload.role === "CUSTOMER") {
//       const customer = await router.executeOnShard(
//         payload.userId,
//         async (db) => {
//           return db.customer.findUnique({
//             where: { userId: payload.userId },
//             select: { id: true, userId: true },
//           });
//         }
//       );
//       if (customer) req.customer = customer as any;
//     }

//     next();
//   } catch (err) {
//     // Invalid token — ignore and proceed as guest
//     next();
//   }
// }

import { Request, Response, NextFunction } from "express";
import { ApiKeyService } from "../../../services/merchant/src/service/apikey.service";
import { AuthService } from "../../../services/auth/src/service/auth.service";
import { Logger, SecurityLogger } from "@shared/logger/logger";
import { ShardRouter } from "@shared/database/shard-router";

/**
 * Unified authenticate middleware
 * Supports:
 * 1. API Key (merchant) -> sets req.merchant + req.environment
 * 2. JWT Token (merchant/customer) -> sets req.user + req.merchant/req.customer
 */
export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({
        error: "Missing authorization",
        message: "Provide API key or Bearer token",
      });
    }

    // --------- API KEY AUTH ---------
    let apiKey: string | null = null;

    if (authHeader.startsWith("Bearer sk_")) {
      apiKey = authHeader.slice(7);
    } else if (authHeader.startsWith("sk_")) {
      apiKey = authHeader;
    }

    if (apiKey) {
      const keyData = await ApiKeyService.verify(apiKey);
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

      req.environment = keyData.environment; // TEST | LIVE
      return next();
    }

    // --------- BEARER TOKEN ---------
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Invalid authorization header" });
    }

    const token = authHeader.slice(7);
    const payload = AuthService.verifyAccessToken(token);

    req.user = payload;

    //lLoad merchant/customer if needed
    if (payload.role === "MERCHANT") {
      // Load merchant from shard
      const merchant = await getMerchant(payload.userId);
      if (merchant) req.merchant = merchant;
    } else if (payload.role === "CUSTOMER") {
      const customer = await getCustomer(payload.userId);
      if (customer) req.customer = customer;
    }

    next();
  } catch (err: any) {
    Logger.error("Authentication failed", { error: err.message });
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

// helpers for shard loading
async function getMerchant(userId: string) {
  const router = new ShardRouter();
  return router.executeOnShard(userId, async (db) => {
    return db.merchant.findUnique({ where: { userId } });
  });
}

async function getCustomer(userId: string) {
  const router = new ShardRouter();
  return router.executeOnShard(userId, async (db) => {
    return db.customer.findUnique({ where: { userId } });
  });
}
