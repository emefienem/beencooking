"use strict";
// // backend/shared/src/middleware/auth.middleware.ts
// import { Request, Response, NextFunction } from "express";
// import { ApiKeyService } from "../../../services/merchant/src/service/apikey.service";
// import { AuthService } from "../../../services/auth/src/service/auth.service";
// import { Logger, SecurityLogger } from "@shared/logger/logger";
// import { ShardRouter } from "@shared/database/shard-router";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAuthMiddleware = createAuthMiddleware;
const logger_1 = require("../logger/logger");
const shard_router_1 = require("../database/shard-router");
function createAuthMiddleware(apiKeyVerifier, tokenVerifier) {
    return async function authenticate(req, res, next) {
        try {
            const authHeader = req.headers.authorization;
            if (!authHeader) {
                return res.status(401).json({ error: "Missing authorization" });
            }
            // ---- API KEY ----
            let apiKey = null;
            if (authHeader.startsWith("Bearer sk_")) {
                apiKey = authHeader.slice(7);
            }
            else if (authHeader.startsWith("sk_")) {
                apiKey = authHeader;
            }
            if (apiKey) {
                const keyData = await apiKeyVerifier.verify(apiKey);
                if (!keyData) {
                    logger_1.SecurityLogger.unauthorizedAccess(req.ip ?? "unknown", "Invalid API key");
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
                };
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
                if (merchant)
                    req.merchant = merchant;
                // req.merchant = await getMerchant(payload.userId);
            }
            if (payload.role === "CUSTOMER") {
                const customer = await getCustomer(payload.userId);
                if (customer)
                    req.customer = customer;
            }
            next();
        }
        catch (err) {
            logger_1.Logger.error("Authentication failed", { error: err.message });
            return res.status(401).json({ error: "Invalid token" });
        }
    };
}
// helpers
async function getMerchant(userId) {
    const router = new shard_router_1.ShardRouter();
    return router.executeScoped(userId, (db) => db.merchant.findUnique({ where: { userId } }));
}
async function getCustomer(userId) {
    const router = new shard_router_1.ShardRouter();
    return router.executeScoped(userId, (db) => db.customer.findUnique({ where: { userId } }));
}
