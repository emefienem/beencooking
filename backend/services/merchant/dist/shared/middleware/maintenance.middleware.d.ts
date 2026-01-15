import { Request, Response, NextFunction } from "express";
/**
 * Middleware to check if system is in maintenance mode
 * Blocks all requests except admin routes and health checks
 */
export declare const maintenanceMiddleware: (req: Request, res: Response, next: NextFunction) => Promise<void | Response<any, Record<string, any>>>;
//# sourceMappingURL=maintenance.middleware.d.ts.map