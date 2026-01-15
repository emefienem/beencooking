"use strict";
// backend/shared/middleware/maintenance.middleware.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.maintenanceMiddleware = void 0;
const system_flag_guard_1 = require("@shared/guard/system.flag.guard");
const logger_1 = require("@shared/logger/logger");
/**
 * Middleware to check if system is in maintenance mode
 * Blocks all requests except admin routes and health checks
 */
const maintenanceMiddleware = async (req, res, next) => {
    // Skip maintenance check for admin routes and health checks
    const exemptPaths = ["/health", "/status", "/api/admin", "/admin"];
    const isExempt = exemptPaths.some((path) => req.path.startsWith(path));
    if (isExempt) {
        return next();
    }
    try {
        await system_flag_guard_1.SystemFlagGuard.ensureNotInMaintenanceMode();
        next();
    }
    catch (error) {
        logger_1.Logger.warn("Request blocked due to maintenance mode", {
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
exports.maintenanceMiddleware = maintenanceMiddleware;
