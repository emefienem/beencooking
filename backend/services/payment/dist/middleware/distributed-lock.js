"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.distributedLock = distributedLock;
const logger_1 = require("@shared/logger/logger");
function distributedLock(redisClient) {
    return async (req, res, next) => {
        // only apply to mutation endpoints
        if (req.method === "GET" || req.method === "HEAD") {
            return next();
        }
        // normalize resource identifier
        const resourceId = req.params.id ||
            (req.body && req.body.payment_intent_id) ||
            (req.body && req.body.merchant_id);
        if (!resourceId)
            return next();
        // store normalized ID on the request for downstream usage
        req.resourceId = resourceId;
        const lockKey = `request:${req.method}:${req.path}:${resourceId}`;
        const acquireStart = performance.now();
        const lockValue = await redisClient.acquireLock(lockKey, 30);
        logger_1.Logger.info("DistributedLock acquire", {
            ms: performance.now() - acquireStart,
            resourceId,
        });
        if (!lockValue) {
            return res.status(409).json({
                success: false,
                error: "Resource is locked, please try again",
            });
        }
        // store lock value for cleanup
        req.lockKey = lockKey;
        req.lockValue = lockValue;
        // release lock after response
        res.on("finish", async () => {
            await redisClient.releaseLock(lockKey, lockValue);
        });
        next();
    };
}
