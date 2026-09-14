"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAuthMiddleware = createAuthMiddleware;
const logger_1 = require("../logger/logger");
const shard_router_1 = require("../database/shard-router");
const shardRouter = new shard_router_1.ShardRouter();
function createAuthMiddleware(apiKeyVerifier, tokenVerifier) {
    return async function authenticate(req, res, next) {
        try {
            const authHeader = req.headers.authorization;
            if (!authHeader) {
                return res.status(401).json({
                    error: "Missing authorization",
                });
            }
            let apiKey = null;
            if (authHeader.startsWith("Bearer sk_test_")) {
                apiKey = authHeader.slice(7);
            }
            else if (authHeader.startsWith("Bearer sk_live_")) {
                apiKey = authHeader.slice(7);
            }
            else if (authHeader.startsWith("sk_test_")) {
                apiKey = authHeader;
            }
            else if (authHeader.startsWith("sk_live_")) {
                apiKey = authHeader;
            }
            if (apiKey) {
                const keyData = await apiKeyVerifier.verify(apiKey);
                if (!keyData) {
                    logger_1.SecurityLogger.unauthorizedAccess(req.ip ?? "unknown", "Invalid API key");
                    return res.status(401).json({
                        error: "Invalid API key",
                    });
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
            if (!authHeader.startsWith("Bearer ")) {
                return res.status(401).json({
                    error: "Invalid authorization header",
                });
            }
            const token = authHeader.slice(7);
            const payload = tokenVerifier.verifyAccessToken(token);
            if (payload.isDemo &&
                payload.demoExpiresAt &&
                new Date(payload.demoExpiresAt) <= new Date()) {
                return res.status(401).json({
                    error: "Demo session expired",
                    message: "Your demo session has expired. Start a new demo session.",
                });
            }
            req.user = payload;
            if (payload.role === "MERCHANT") {
                const merchant = await getMerchant(payload.userId);
                if (!merchant) {
                    return res.status(401).json({
                        error: "Merchant not found",
                    });
                }
                req.merchant = merchant;
                if (payload.isDemo && !merchant.isDemo) {
                    logger_1.SecurityLogger.unauthorizedAccess(req.ip ?? "unknown", "Demo token used with non-demo merchant");
                    return res.status(401).json({
                        error: "Invalid demo session",
                    });
                }
            }
            if (payload.role === "CUSTOMER") {
                const customer = await getCustomer(payload.userId);
                if (customer) {
                    req.customer = customer;
                }
            }
            next();
        }
        catch (err) {
            logger_1.Logger.error("Authentication failed", {
                error: err.message,
            });
            return res.status(401).json({
                error: "Invalid token",
            });
        }
    };
}
async function getMerchant(userId) {
    return shardRouter.executeScoped(userId, (db) => db.merchant.findUnique({
        where: { userId },
    }));
}
async function getCustomer(userId) {
    return shardRouter.executeScoped(userId, (db) => db.customer.findUnique({
        where: { userId },
    }));
}
