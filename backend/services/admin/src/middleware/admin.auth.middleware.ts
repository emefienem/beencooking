// backend/services/admin/src/middleware/admin.auth.middleware.ts
import { NextFunction, Request, Response } from "express";
import { AdminAuthService } from "../service/admin.auth.service";
import { RedisClient } from "@shared/database/redis";
import { AdminPermissions } from "../types/admin.types";

// create a factory function that returns the middleware
export const createAdminAuthMiddleware = (redis: RedisClient) => {
  const authService = new AdminAuthService(redis);

  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;

      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res
          .status(401)
          .json({ error: "No authorization token provided" });
      }

      const token = authHeader.substring(7);
      const session = await authService.verifySession(token);

      if (!session) {
        return res.status(401).json({ error: "Invalid or expired session" });
      }

      // optional: Check IP allowlist if enabled
      const ipAddress = req.ip || req.socket.remoteAddress || "";
      const ipAllowed = await authService.checkIPAllowlist(ipAddress);

      if (!ipAllowed)
        return res.status(403).json({ error: "IP address not allowed" });

      // attach admin session to request
      (req as any).admin = session;
      next();
    } catch (error: any) {
      return res.status(401).json({ error: error.message });
    }
  };
};

// create a factory function for permission checks
export const createRequirePermission = (redis: RedisClient) => {
  const authService = new AdminAuthService(redis);

  return (permission: keyof AdminPermissions) => {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        const admin = (req as any).admin;

        if (!admin) {
          return res.status(401).json({ error: "Not authenticated" });
        }

        const permissions = authService.getPermissions(admin.role);

        if (!permissions[permission]) {
          return res.status(403).json({
            error: "Insufficient permissions",
            required: permission,
          });
        }

        next();
      } catch (error: any) {
        return res.status(403).json({ error: error.message });
      }
    };
  };
};
