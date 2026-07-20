// backend/services/payment/src/middleware/distributed-lock.ts
import { Request, Response, NextFunction } from "express";
import { RedisClient } from "../../../../shared/src/database/redis";
import { Logger } from "@shared/logger/logger";

export function distributedLock(redisClient: RedisClient) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // only apply to mutation endpoints
    if (req.method === "GET" || req.method === "HEAD") {
      return next();
    }

    // normalize resource identifier
    const resourceId =
      req.params.id ||
      (req.body && req.body.payment_intent_id) ||
      (req.body && req.body.merchant_id);

    if (!resourceId) return next();

    // store normalized ID on the request for downstream usage
    (req as any).resourceId = resourceId;

    const lockKey = `request:${req.method}:${req.path}:${resourceId}`;
    const acquireStart = performance.now();
    const lockValue = await redisClient.acquireLock(lockKey, 30);

    Logger.info("DistributedLock acquire", {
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
    (req as any).lockKey = lockKey;
    (req as any).lockValue = lockValue;

    // release lock after response
    res.on("finish", async () => {
      await redisClient.releaseLock(lockKey, lockValue);
    });

    next();
  };
}
