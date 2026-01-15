"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRequirePermission = exports.createAdminAuthMiddleware = void 0;
const admin_auth_service_1 = require("../service/admin.auth.service");
// create a factory function that returns the middleware
const createAdminAuthMiddleware = (redis) => {
    const authService = new admin_auth_service_1.AdminAuthService(redis);
    return async (req, res, next) => {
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
            req.admin = session;
            next();
        }
        catch (error) {
            return res.status(401).json({ error: error.message });
        }
    };
};
exports.createAdminAuthMiddleware = createAdminAuthMiddleware;
// create a factory function for permission checks
const createRequirePermission = (redis) => {
    const authService = new admin_auth_service_1.AdminAuthService(redis);
    return (permission) => {
        return async (req, res, next) => {
            try {
                const admin = req.admin;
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
            }
            catch (error) {
                return res.status(403).json({ error: error.message });
            }
        };
    };
};
exports.createRequirePermission = createRequirePermission;
