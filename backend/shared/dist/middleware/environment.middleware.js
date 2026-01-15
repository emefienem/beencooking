"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.environmentRouteMiddleware = environmentRouteMiddleware;
const prisma_1 = require("@shared/generated/prisma");
function environmentRouteMiddleware(req, res, next) {
    const pathEnv = extractEnvironmentFromPath(req.path);
    if (!pathEnv) {
        return res.status(400).json({
            error: "Invalid endpoint",
            message: "Use /v1/test/* or /v1/live/* endpoints",
        });
    }
    // only validate environment for merchants using API keys
    if (req.environment) {
        const expected = pathEnv === "test" ? prisma_1.ApiKeyEnvironment.TEST : prisma_1.ApiKeyEnvironment.LIVE;
        if (req.environment !== expected) {
            return res.status(403).json({
                error: "Environment mismatch",
                message: `Cannot use ${req.environment.toLowerCase()} key with /v1/${pathEnv}/* endpoint`,
            });
        }
    }
    // attach path environment for all requests (merchant or customer)
    req.pathEnvironment = pathEnv;
    next();
}
function extractEnvironmentFromPath(path) {
    if (path.startsWith("/v1/test/"))
        return "test";
    if (path.startsWith("/v1/live/"))
        return "live";
    return null;
}
