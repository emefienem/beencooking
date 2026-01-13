// backend/shared/middleware/maintenance.middleware.ts

import { Request, Response, NextFunction } from "express";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";
import { Logger } from "@shared/logger/logger";

/**
 * Middleware to check if system is in maintenance mode
 * Blocks all requests except admin routes and health checks
 */
export const maintenanceMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // Skip maintenance check for admin routes and health checks
  const exemptPaths = ["/health", "/status", "/api/admin", "/admin"];

  const isExempt = exemptPaths.some((path) => req.path.startsWith(path));

  if (isExempt) {
    return next();
  }

  try {
    await SystemFlagGuard.ensureNotInMaintenanceMode();
    next();
  } catch (error) {
    Logger.warn("Request blocked due to maintenance mode", {
      path: req.path,
      method: req.method,
      ip: req.ip,
    });

    return res.status(503).json({
      error: "Service Unavailable",
      message: "System is currently under maintenance. Please try again later.",
      maintenanceMode: true,
      retryAfter: 3600, // Suggest retry after 1 hour
    });
  }
};
