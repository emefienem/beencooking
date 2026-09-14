"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.environmentRouteMiddleware = environmentRouteMiddleware;
const prisma_1 = require("../generated/prisma");
function environmentRouteMiddleware(req, res, next) {
    const pathEnv = extractEnvironmentFromPath(req.path);
    if (!pathEnv) {
        return res.status(400).json({
            error: "Invalid endpoint",
            message: "Use /v1/test/* or /v1/live/* endpoints",
        });
    }
    if (req.merchant?.isDemo && pathEnv === "live") {
        return res.status(403).json({
            error: "Demo environment restriction",
            message: "Live mode is unavailable for demo accounts.",
        });
    }
    if (req.environment) {
        const expected = pathEnv === "test" ? prisma_1.ApiKeyEnvironment.TEST : prisma_1.ApiKeyEnvironment.LIVE;
        if (req.environment !== expected) {
            return res.status(403).json({
                error: "Environment mismatch",
                message: `Cannot use ${req.environment.toLowerCase()} key with /v1/${pathEnv}/* endpoint`,
            });
        }
    }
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
