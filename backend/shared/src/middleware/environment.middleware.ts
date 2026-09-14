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

  if (req.merchant?.isDemo && pathEnv === "live") {
    return res.status(403).json({
      error: "Demo environment restriction",
      message: "Live mode is unavailable for demo accounts.",
    });
  }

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

  req.pathEnvironment = pathEnv;

  next();
}

function extractEnvironmentFromPath(path: string): "test" | "live" | null {
  if (path.startsWith("/v1/test/")) return "test";
  if (path.startsWith("/v1/live/")) return "live";

  return null;
}
