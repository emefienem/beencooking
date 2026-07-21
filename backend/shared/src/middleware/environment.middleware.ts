// backend/shared/src/middleware/environment.middleware.ts
import { Request, Response, NextFunction } from "express";
import { ApiKeyEnvironment } from "@shared/generated/prisma";

export function environmentRouteMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const pathEnv = extractEnvironmentFromPath(req.path);
  if (!pathEnv) {
    return res.status(400).json({
      error: "Invalid endpoint",
      message: "Use /v1/test/* or /v1/live/* endpoints",
    });
  }

  // only validate environment for merchants using API keys
  if (req.environment) {
    const expected =
      pathEnv === "test" ? ApiKeyEnvironment.TEST : ApiKeyEnvironment.LIVE;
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

function extractEnvironmentFromPath(path: string): "test" | "live" | null {
  if (path.startsWith("/v1/test/")) return "test";
  if (path.startsWith("/v1/live/")) return "live";
  return null;
}
