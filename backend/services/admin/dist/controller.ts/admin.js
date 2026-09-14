"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminController = void 0;
const express_1 = require("express");
const bcrypt_1 = __importDefault(require("bcrypt"));
const admin_auth_middleware_1 = require("../middleware/admin.auth.middleware");
const global_prisma_1 = require("@shared/database/global-prisma");
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
class AdminController {
    constructor(shardRouter, redisClient, adminService, disputeService, eventService, adminAuthService, providerRegistry) {
        this.shardRouter = shardRouter;
        this.redisClient = redisClient;
        this.adminService = adminService;
        this.disputeService = disputeService;
        this.eventService = eventService;
        this.adminAuthService = adminAuthService;
        this.providerRegistry = providerRegistry;
        this.router = (0, express_1.Router)();
        this.adminAuthMiddleware = (0, admin_auth_middleware_1.createAdminAuthMiddleware)(redisClient);
        this.requirePermission = (0, admin_auth_middleware_1.createRequirePermission)(redisClient);
        this.initializeRoutes();
    }
    initializeRoutes() {
        // ==================== ADMIN AUTH ROUTES ====================
        this.router.post("/auth/login", this.login.bind(this));
        this.router.post("/auth/verify-2fa", this.verifyTwoFactor.bind(this));
        this.router.post("/auth/logout", this.adminAuthMiddleware, this.logout.bind(this));
        this.router.post("/auth/setup-2fa", this.adminAuthMiddleware, this.setup2FA.bind(this));
        this.router.post("/auth/confirm-2fa", this.adminAuthMiddleware, this.confirm2FA.bind(this));
        this.router.get("/auth/profile", this.adminAuthMiddleware, this.getProfile.bind(this));
        // ==================== SYSTEM MANAGEMENT ====================
        this.router.get("/system/health", this.adminAuthMiddleware, this.requirePermission("canViewAuditLogs"), this.getSystemHealth.bind(this));
        this.router.post("/system/maintenance", this.adminAuthMiddleware, this.requirePermission("canToggleSystemFeatures"), this.toggleMaintenanceMode.bind(this));
        this.router.post("/system/payments", this.adminAuthMiddleware, this.requirePermission("canToggleSystemFeatures"), this.togglePayments.bind(this));
        this.router.post("/system/risk-engine", this.adminAuthMiddleware, this.requirePermission("canToggleSystemFeatures"), this.toggleRiskEngine.bind(this));
        this.router.post("/system/webhooks", this.adminAuthMiddleware, this.requirePermission("canToggleSystemFeatures"), this.toggleWebhooks.bind(this));
        this.router.get("/system/providers", this.adminAuthMiddleware, this.requirePermission("canToggleSystemFeatures"), this.getProviderStatus.bind(this));
        this.router.post("/system/providers/:provider/toggle", this.adminAuthMiddleware, this.requirePermission("canToggleSystemFeatures"), this.toggleProvider.bind(this));
        // ==================== MERCHANT MANAGEMENT ====================
        this.router.get("/merchants", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.searchMerchants.bind(this));
        this.router.get("/merchants/:merchantId/profile", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getMerchantProfile.bind(this));
        this.router.post("/merchants/:merchantId/suspend", this.adminAuthMiddleware, this.requirePermission("canSuspendMerchants"), this.suspendMerchant.bind(this));
        this.router.post("/merchants/:merchantId/unsuspend", this.adminAuthMiddleware, this.requirePermission("canModifyMerchants"), this.unsuspendMerchant.bind(this));
        this.router.post("/merchants/:merchantId/deactivate-owner", this.adminAuthMiddleware, this.requirePermission("canDeactivateMerchants"), this.deactivateMerchantOwner.bind(this));
        this.router.post("/merchants/:merchantId/reactivate-owner", this.adminAuthMiddleware, this.requirePermission("canModifyMerchants"), this.reactivateMerchantOwner.bind(this));
        this.router.post("/merchants/:merchantId/flag-high-risk", this.adminAuthMiddleware, this.requirePermission("canModifyRiskEngine"), this.flagMerchantHighRisk.bind(this));
        this.router.post("/merchants/:merchantId/unflag-high-risk", this.adminAuthMiddleware, this.requirePermission("canModifyRiskEngine"), this.unflagMerchantHighRisk.bind(this));
        this.router.post("/merchants/:merchantId/payouts/hold", this.adminAuthMiddleware, this.requirePermission("canModifyMerchants"), this.setPayoutHold.bind(this));
        this.router.get("/disputes/queue", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getDisputeQueue.bind(this));
        this.router.get("/disputes/:disputeId", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getDisputeDetails.bind(this));
        this.router.post("/disputes/:disputeId/start-review", this.adminAuthMiddleware, this.requirePermission("canModifyRiskEngine"), this.startDisputeReview.bind(this));
        this.router.post("/disputes/:disputeId/resolve", this.adminAuthMiddleware, this.requirePermission("canModifyRiskEngine"), this.resolveDisputeAdmin.bind(this));
        this.router.post("/merchants/:merchantId/kyc/approve", this.adminAuthMiddleware, this.requirePermission("canModifyMerchants"), this.approveKYC.bind(this));
        this.router.post("/merchants/:merchantId/kyc/reject", this.adminAuthMiddleware, this.requirePermission("canModifyMerchants"), this.rejectKYC.bind(this));
        this.router.post("/merchants/:merchantId/kyc/revoke", this.adminAuthMiddleware, this.requirePermission("canModifyMerchants"), this.revokeKYC.bind(this));
        // ==================== COMPLIANCE OVERVIEW ====================
        this.router.get("/compliance/overview", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getComplianceOverview.bind(this));
        this.router.get("/compliance/restricted-merchants", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getRestrictedMerchants.bind(this));
        // ==================== KYC ====================
        this.router.get("/kyc/queue", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getKYCQueue.bind(this));
        this.router.get("/kyc/:merchantId/details", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getKYCSubmissionDetails.bind(this));
        // ==================== TRANSACTION OVERSIGHT ====================
        this.router.get("/transactions", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.searchTransactions.bind(this));
        this.router.get("/transactions/:transactionId", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getTransactionDetails.bind(this));
        this.router.post("/transactions/:transactionId/notes", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.addTransactionNote.bind(this));
        this.router.post("/transactions/:transactionId/mark-fraud", this.adminAuthMiddleware, this.requirePermission("canModifyRiskEngine"), this.markTransactionFraud.bind(this));
        // ==================== RISK ENGINE ====================
        this.router.get("/risk/config", this.adminAuthMiddleware, this.requirePermission("canModifyRiskEngine"), this.getRiskEngineConfig.bind(this));
        this.router.put("/risk/config/update", this.adminAuthMiddleware, this.requirePermission("canModifyRiskEngine"), this.updateRiskEngineConfig.bind(this));
        this.router.get("/risk/distribution", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getRiskDistribution.bind(this));
        this.router.get("/risk/top-signals", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getTopRiskSignals.bind(this));
        // ==================== WEBHOOKS ====================
        this.router.get("/webhooks/stats", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getWebhookStats.bind(this));
        this.router.post("/webhooks/:webhookId/retry", this.adminAuthMiddleware, this.requirePermission("canToggleSystemFeatures"), this.retryWebhook.bind(this));
        this.router.post("/webhooks/merchants/:merchantId/pause", this.adminAuthMiddleware, this.requirePermission("canModifyMerchants"), this.pauseMerchantWebhooks.bind(this));
        // ==================== AUDIT LOGS ====================
        this.router.get("/audit-logs", this.adminAuthMiddleware, this.requirePermission("canViewAuditLogs"), this.getAuditLogs.bind(this));
        // ==================== FEE REVENUE ====================
        this.router.get("/revenue/summary", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), // same note as before re: dedicated permission
        this.getPlatformRevenue.bind(this));
        // ==================== ADMIN MANAGEMENT ====================
        this.router.get("/admins", this.adminAuthMiddleware, this.requirePermission("canManageAdmins"), this.getAllAdmins.bind(this));
        this.router.post("/admins", this.adminAuthMiddleware, this.requirePermission("canManageAdmins"), this.createAdmin.bind(this));
        this.router.put("/admins/:adminId/role", this.adminAuthMiddleware, this.requirePermission("canManageAdmins"), this.updateAdminRole.bind(this));
        this.router.delete("/admins/:adminId", this.adminAuthMiddleware, this.requirePermission("canManageAdmins"), this.deactivateAdmin.bind(this));
        // ==================== IP ALLOWLIST MANAGEMENT ====================
        // this.router.get(
        //   "/ip-allowlist",
        //   this.adminAuthMiddleware,
        //   this.requirePermission("canManageAdmins"),
        //   this.getIPAllowlist.bind(this)
        // );
        this.router.post("/ip-allowlist", this.adminAuthMiddleware, this.requirePermission("canManageAdmins"), this.addIPToAllowlist.bind(this));
        this.router.delete("/ip-allowlist/:ipAddress", this.adminAuthMiddleware, this.requirePermission("canManageAdmins"), this.removeIPFromAllowlist.bind(this));
        // ==================== EMERGENCY CONTROLS ====================
        this.router.post("/emergency/activate", this.adminAuthMiddleware, this.requirePermission("canToggleSystemFeatures"), this.activateGlobalKillSwitch.bind(this));
        this.router.post("/emergency/deactivate", this.adminAuthMiddleware, this.requirePermission("canToggleSystemFeatures"), this.deactivateGlobalKillSwitch.bind(this));
        this.router.get("/v1/early-access", this.adminAuthMiddleware, this.getEarlyAccessRequests.bind(this));
        this.router.get("/v1/early-access/stats", this.adminAuthMiddleware, this.getEarlyAccessStats.bind(this));
        this.router.get("/v1/early-access/export", this.adminAuthMiddleware, this.exportEarlyAccessRequests.bind(this));
        this.router.get("/disputes/adyen-emergency-refunds", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getAdyenEmergencyRefunds.bind(this));
        this.router.get("/refunds/stuck", this.adminAuthMiddleware, this.requirePermission("canViewTransactions"), this.getStuckProviderRefunds.bind(this));
    }
    // ==================== ADMIN AUTH SERVICE ====================
    async getAllAdmins(req, res) {
        try {
            const admins = await global_prisma_1.GlobalPrisma.globalUser.findMany({
                where: { role: "ADMIN" },
                include: {
                    adminProfile: true,
                },
                orderBy: { createdAt: "desc" },
            });
            return res.json({
                admins: admins.map((admin) => ({
                    id: admin.id,
                    email: admin.email,
                    role: admin.adminProfile?.role || null,
                    isActive: admin.isActive && admin.adminProfile?.isActive,
                    twoFactorEnabled: admin.twoFactorEnabled,
                    createdAt: admin.createdAt,
                })),
            });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async createAdmin(req, res) {
        try {
            const { email, password, role } = req.body;
            const admin = req.admin;
            if (!email || !password || !role) {
                return res
                    .status(400)
                    .json({ error: "Email, password, and role are required" });
            }
            // Check if email already exists
            const existingUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
                where: { email },
            });
            if (existingUser) {
                return res.status(400).json({ error: "Email already exists" });
            }
            // Hash password
            const hashedPassword = await bcrypt_1.default.hash(password, 12);
            const userId = crypto.randomUUID();
            // Create admin user
            const newAdmin = await global_prisma_1.GlobalPrisma.globalUser.create({
                data: {
                    id: userId,
                    email,
                    passwordHash: hashedPassword,
                    role: "ADMIN",
                    country: prisma_1.SupportedCountry.IT, // Default country
                    defaultCurrency: prisma_1.Currency.EUR,
                    isActive: true,
                    shardKey: "global", // Admin users are in global shard
                    adminProfile: {
                        create: {
                            role: role,
                            isActive: true,
                        },
                    },
                },
                include: {
                    adminProfile: true,
                },
            });
            logger_1.AuditLogger.audit("admin.created", {
                actor: admin.adminId,
                actorType: "ADMIN",
                userId: newAdmin.id,
                metadata: { email, role },
            });
            return res.status(201).json({
                message: "Admin created successfully",
                admin: {
                    id: newAdmin.id,
                    email: newAdmin.email,
                    role: newAdmin.adminProfile?.role,
                },
            });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async updateAdminRole(req, res) {
        try {
            const { adminId } = req.params;
            const { role, reason } = req.body;
            const admin = req.admin;
            if (!role) {
                return res.status(400).json({ error: "Role is required" });
            }
            await this.adminAuthService.setAdminRole(adminId, role, admin.adminId, reason);
            return res.json({ message: "Admin role updated successfully" });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async deactivateAdmin(req, res) {
        try {
            const { adminId } = req.params;
            const admin = req.admin;
            // Cannot deactivate self
            if (adminId === admin.adminId) {
                return res.status(400).json({ error: "Cannot deactivate yourself" });
            }
            await global_prisma_1.GlobalPrisma.$transaction([
                global_prisma_1.GlobalPrisma.globalUser.update({
                    where: { id: adminId },
                    data: { isActive: false },
                }),
                global_prisma_1.GlobalPrisma.adminProfile.update({
                    where: { userId: adminId },
                    data: { isActive: false },
                }),
            ]);
            // Delete all active sessions
            await global_prisma_1.GlobalPrisma.adminSession.deleteMany({
                where: { userId: adminId },
            });
            logger_1.AuditLogger.audit("admin.deactivated", {
                actor: admin.adminId,
                actorType: "ADMIN",
                userId: adminId,
            });
            return res.json({ message: "Admin deactivated successfully" });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async login(req, res) {
        try {
            const { email, password } = req.body;
            const ipAddress = req.headers["x-forwarded-for"]?.split(",")[0] ||
                req.socket.remoteAddress ||
                "";
            if (!email || !password) {
                return res.status(400).json({ error: "Email and password required" });
            }
            const result = await this.adminAuthService.login(email, password, ipAddress);
            return res.json(result);
        }
        catch (error) {
            return res.status(401).json({ error: error.message });
        }
    }
    async verifyTwoFactor(req, res) {
        try {
            const { tempToken, code } = req.body;
            if (!tempToken || !code) {
                return res.status(400).json({ error: "Temp token and code required" });
            }
            const sessionToken = await this.adminAuthService.verifyTwoFactor(tempToken, code);
            return res.json({ sessionToken });
        }
        catch (error) {
            return res.status(401).json({ error: error.message });
        }
    }
    async logout(req, res) {
        try {
            const authHeader = req.headers.authorization;
            const token = authHeader?.substring(7);
            if (token) {
                await this.adminAuthService.logout(token);
            }
            return res.json({ message: "Logged out successfully" });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async setup2FA(req, res) {
        try {
            const admin = req.admin;
            const result = await this.adminAuthService.setup2FA(admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async confirm2FA(req, res) {
        try {
            const admin = req.admin;
            const { code } = req.body;
            if (!code) {
                return res.status(400).json({ error: "Code required" });
            }
            const success = await this.adminAuthService.confirm2FA(admin.adminId, code);
            if (!success) {
                return res.status(400).json({ error: "Invalid code" });
            }
            return res.json({ message: "2FA enabled successfully" });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getProfile(req, res) {
        try {
            const admin = req.admin;
            const permissions = this.adminAuthService.getPermissions(admin.role);
            return res.json({
                adminId: admin.adminId,
                email: admin.email,
                role: admin.role,
                permissions,
                twoFactorEnabled: admin.twoFactorVerified,
            });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    // ==================== IP ALLOWLIST METHODS ====================
    async addIPToAllowlist(req, res) {
        try {
            const { ipAddress } = req.body;
            const admin = req.admin;
            if (!ipAddress) {
                return res.status(400).json({ error: "IP address is required" });
            }
            // Validate IP address format
            const ipRegex = /^(\d{1,3}\.){3}\d{1,3}$/;
            if (!ipRegex.test(ipAddress)) {
                return res.status(400).json({ error: "Invalid IP address format" });
            }
            await this.adminAuthService.addIPToAllowlist(ipAddress, admin.adminId);
            return res.json({ message: "IP address added to allowlist" });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async removeIPFromAllowlist(req, res) {
        try {
            const { ipAddress } = req.params;
            const admin = req.admin;
            await this.adminAuthService.removeIPFromAllowlist(ipAddress, admin.adminId);
            return res.json({ message: "IP address removed from allowlist" });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    // ==================== EMERGENCY CONTROLS ====================
    async activateGlobalKillSwitch(req, res) {
        try {
            const { reason } = req.body;
            const admin = req.admin;
            if (!reason) {
                return res.status(400).json({ error: "Reason is required" });
            }
            await this.adminService.activateGlobalKillSwitch(reason, admin.adminId);
            return res.json({
                message: "Global kill switch activated",
                activatedBy: admin.email,
                reason,
            });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async deactivateGlobalKillSwitch(req, res) {
        try {
            const admin = req.admin;
            await this.adminService.deactivateGlobalKillSwitch(admin.adminId);
            return res.json({
                message: "Global kill switch deactivated",
                deactivatedBy: admin.email,
            });
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    // ==================== ADMIN  SERVICE ====================
    async getSystemHealth(req, res) {
        try {
            const health = await this.adminService.getSystemHealth();
            return res.json(health);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getEarlyAccessRequests(req, res) {
        try {
            const filters = {
                role: req.query.role,
                country: req.query.country,
                search: req.query.search,
                startDate: req.query.startDate
                    ? new Date(req.query.startDate)
                    : undefined,
                endDate: req.query.endDate
                    ? new Date(req.query.endDate)
                    : undefined,
                limit: req.query.limit ? Number(req.query.limit) : 50,
                offset: req.query.offset ? Number(req.query.offset) : 0,
            };
            const result = await this.adminService.getEarlyAccessRequests(filters);
            res.json(result);
        }
        catch (error) {
            logger_1.Logger.error("Failed to fetch early access requests", { error });
            res.status(500).json({ error: error.message });
        }
    }
    async getEarlyAccessStats(req, res) {
        try {
            const stats = await this.adminService.getEarlyAccessStats();
            res.json(stats);
        }
        catch (error) {
            logger_1.Logger.error("Failed to fetch early access stats", { error });
            res.status(500).json({ error: error.message });
        }
    }
    async exportEarlyAccessRequests(req, res) {
        try {
            const filters = {
                role: req.query.role,
                country: req.query.country,
                startDate: req.query.startDate
                    ? new Date(req.query.startDate)
                    : undefined,
                endDate: req.query.endDate
                    ? new Date(req.query.endDate)
                    : undefined,
            };
            const { headers, rows } = await this.adminService.exportEarlyAccessRequests(filters);
            const csv = [
                headers.join(","),
                ...rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")),
            ].join("\n");
            res.setHeader("Content-Type", "text/csv");
            res.setHeader("Content-Disposition", `attachment; filename="early-access-${Date.now()}.csv"`);
            res.send(csv);
        }
        catch (error) {
            logger_1.Logger.error("Failed to export early access requests", { error });
            res.status(500).json({ error: error.message });
        }
    }
    async toggleMaintenanceMode(req, res) {
        try {
            const admin = req.admin;
            const { enabled } = req.body;
            if (typeof enabled !== "boolean") {
                return res.status(400).json({ error: "enabled must be boolean" });
            }
            const result = await this.adminService.toggleMaintenanceMode(enabled, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async togglePayments(req, res) {
        try {
            const admin = req.admin;
            const { enabled } = req.body;
            const result = await this.adminService.togglePayments(enabled, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async toggleRiskEngine(req, res) {
        try {
            const admin = req.admin;
            const { enabled } = req.body;
            const result = await this.adminService.toggleRiskEngine(enabled, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async toggleWebhooks(req, res) {
        try {
            const admin = req.admin;
            const { enabled } = req.body;
            const result = await this.adminService.toggleWebhooks(enabled, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getProviderStatus(req, res) {
        try {
            const result = await this.adminService.getProviderStatus();
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async toggleProvider(req, res) {
        try {
            const admin = req.admin;
            const provider = req.params.provider?.toUpperCase();
            const { enabled } = req.body;
            if (!["STRIPE", "ADYEN"].includes(provider)) {
                return res.status(400).json({ error: "Unknown provider" });
            }
            if (typeof enabled !== "boolean") {
                return res.status(400).json({ error: "enabled must be boolean" });
            }
            const result = await this.adminService.toggleProvider(provider, enabled, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    // ==================== MERCHANT MANAGEMENT ====================
    async searchMerchants(req, res) {
        try {
            const filters = {
                name: req.query.name,
                email: req.query.email,
                merchantId: req.query.merchantId,
                status: req.query.status,
                kycStatus: req.query.kycStatus,
                tier: req.query.tier,
                limit: parseInt(req.query.limit) || 50,
                offset: parseInt(req.query.offset) || 0,
            };
            const merchants = await this.adminService.searchMerchants(filters);
            return res.json(merchants);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getMerchantProfile(req, res) {
        try {
            const { merchantId } = req.params;
            const profile = await this.adminService.getMerchantProfile(merchantId);
            return res.json(profile);
        }
        catch (error) {
            return res.status(404).json({ error: error.message });
        }
    }
    async suspendMerchant(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const { reason } = req.body;
            if (!reason) {
                return res.status(400).json({ error: "Reason required" });
            }
            const result = await this.adminService.suspendMerchant(merchantId, reason, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async unsuspendMerchant(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const result = await this.adminService.unsuspendMerchant(merchantId, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async deactivateMerchantOwner(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const { reason } = req.body;
            if (!reason) {
                return res.status(400).json({ error: "Reason required" });
            }
            const result = await this.adminService.deactivateMerchantOwner(merchantId, reason, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async reactivateMerchantOwner(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const result = await this.adminService.reactivateMerchantOwner(merchantId, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async flagMerchantHighRisk(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const { reason, holdPayouts } = req.body;
            if (!reason)
                return res.status(400).json({ error: "Reason required" });
            const result = await this.adminService.flagMerchantHighRisk(merchantId, admin.adminId, reason, holdPayouts !== false);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async unflagMerchantHighRisk(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const { reason } = req.body;
            if (!reason)
                return res.status(400).json({ error: "Reason required" });
            const result = await this.adminService.unflagMerchantHighRisk(merchantId, admin.adminId, reason);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async setPayoutHold(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const { held, reason } = req.body;
            if (typeof held !== "boolean") {
                return res.status(400).json({ error: "held must be boolean" });
            }
            const result = await this.adminService.setMerchantPayoutHold(merchantId, admin.adminId, held, reason);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getDisputeQueue(req, res) {
        try {
            const status = req.query.status;
            const environment = req.query.environment;
            const limit = parseInt(req.query.limit) || 50;
            const offset = parseInt(req.query.offset) || 0;
            const result = await this.adminService.getDisputeQueue({
                status,
                environment,
                limit,
                offset,
            });
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getDisputeDetails(req, res) {
        try {
            const result = await this.adminService.getDisputeDetails(req.params.disputeId);
            return res.json(result);
        }
        catch (error) {
            return res.status(404).json({ error: error.message });
        }
    }
    async startDisputeReview(req, res) {
        try {
            const admin = req.admin;
            const result = await this.adminService.startDisputeReview(req.params.disputeId, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(400).json({ error: error.message });
        }
    }
    async resolveDisputeAdmin(req, res) {
        try {
            const admin = req.admin;
            const { outcome } = req.body;
            if (!outcome ||
                ![prisma_1.DisputeStatus.MERCHANT_WON, prisma_1.DisputeStatus.CUSTOMER_WON].includes(outcome)) {
                return res.status(400).json({ error: "Valid outcome is required" });
            }
            const result = await this.adminService.resolveDispute(req.params.disputeId, outcome, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(400).json({ error: error.message });
        }
    }
    async getComplianceOverview(req, res) {
        try {
            const overview = await this.adminService.getComplianceOverview();
            return res.json(overview);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getRestrictedMerchants(req, res) {
        try {
            const limit = parseInt(req.query.limit) || 50;
            const offset = parseInt(req.query.offset) || 0;
            const result = await this.adminService.getRestrictedMerchants({
                limit,
                offset,
            });
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    // ==================== TRANSACTION OVERSIGHT ====================
    async searchTransactions(req, res) {
        try {
            const rawEnv = req.query.environment?.toUpperCase();
            const environment = rawEnv === "LIVE" || rawEnv === "TEST" || rawEnv === "ALL"
                ? rawEnv
                : "LIVE";
            const filters = {
                merchantId: req.query.merchantId,
                riskScore: req.query.riskScoreMin || req.query.riskScoreMax
                    ? {
                        min: req.query.riskScoreMin
                            ? parseInt(req.query.riskScoreMin)
                            : undefined,
                        max: req.query.riskScoreMax
                            ? parseInt(req.query.riskScoreMax)
                            : undefined,
                    }
                    : undefined,
                amount: req.query.amountMin || req.query.amountMax
                    ? {
                        min: req.query.amountMin
                            ? parseFloat(req.query.amountMin)
                            : undefined,
                        max: req.query.amountMax
                            ? parseFloat(req.query.amountMax)
                            : undefined,
                    }
                    : undefined,
                country: req.query.country,
                decision: req.query.decision,
                status: req.query.status,
                environment,
                startDate: req.query.startDate
                    ? new Date(req.query.startDate)
                    : undefined,
                endDate: req.query.endDate
                    ? new Date(req.query.endDate)
                    : undefined,
                limit: parseInt(req.query.limit) || 50,
                offset: parseInt(req.query.offset) || 0,
            };
            const result = await this.adminService.searchTransactions(filters);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getTransactionDetails(req, res) {
        try {
            const { transactionId } = req.params;
            const details = await this.adminService.getTransactionDetails(transactionId);
            return res.json(details);
        }
        catch (error) {
            return res.status(404).json({ error: error.message });
        }
    }
    async addTransactionNote(req, res) {
        try {
            const admin = req.admin;
            const { transactionId } = req.params;
            const { note } = req.body;
            if (!note) {
                return res.status(400).json({ error: "Note required" });
            }
            const result = await this.adminService.addTransactionNote(transactionId, note, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async markTransactionFraud(req, res) {
        try {
            const admin = req.admin;
            const { transactionId } = req.params;
            const { isFraud } = req.body;
            if (typeof isFraud !== "boolean") {
                return res.status(400).json({ error: "isFraud must be boolean" });
            }
            const result = await this.adminService.markTransactionFraud(transactionId, isFraud, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    // ==================== RISK ENGINE ====================
    async getRiskEngineConfig(req, res) {
        try {
            const config = await this.adminService.getRiskEngineConfig();
            return res.json(config);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async updateRiskEngineConfig(req, res) {
        try {
            const admin = req.admin;
            const config = req.body;
            const updated = await this.adminService.updateRiskEngineConfig(config, admin.adminId);
            return res.json(updated);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getRiskDistribution(req, res) {
        try {
            const days = parseInt(req.query.days) || 30;
            const distribution = await this.adminService.getRiskDistribution(days);
            return res.json(distribution);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getTopRiskSignals(req, res) {
        try {
            const days = parseInt(req.query.days) || 7;
            const signals = await this.adminService.getTopRiskSignals(days);
            return res.json(signals);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    // ==================== WEBHOOKS ====================
    async getWebhookStats(req, res) {
        try {
            const merchantId = req.query.merchantId;
            const stats = await this.adminService.getWebhookStats(merchantId);
            return res.json(stats);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async retryWebhook(req, res) {
        try {
            const admin = req.admin;
            const { webhookId } = req.params;
            const result = await this.adminService.retryWebhook(webhookId, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async pauseMerchantWebhooks(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const result = await this.adminService.pauseMerchantWebhooks(merchantId, admin.adminId);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async approveKYC(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const { limitedLive, reviewNotes } = req.body;
            const result = await this.adminService.approveKYC(merchantId, admin.adminId, Boolean(limitedLive), reviewNotes);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async rejectKYC(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const { reason } = req.body;
            if (!reason) {
                return res.status(400).json({ error: "Reason required" });
            }
            const result = await this.adminService.rejectKYC(merchantId, admin.adminId, reason);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async revokeKYC(req, res) {
        try {
            const admin = req.admin;
            const { merchantId } = req.params;
            const { reason } = req.body;
            if (!reason) {
                return res.status(400).json({ error: "Reason required" });
            }
            const result = await this.adminService.revokeKYC(merchantId, admin.adminId, reason);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getKYCQueue(req, res) {
        try {
            const limit = parseInt(req.query.limit) || 50;
            const offset = parseInt(req.query.offset) || 0;
            const result = await this.adminService.getKYCQueue({ limit, offset });
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getKYCSubmissionDetails(req, res) {
        try {
            const { merchantId } = req.params;
            const result = await this.adminService.getKYCSubmissionDetails(merchantId);
            return res.json(result);
        }
        catch (error) {
            return res.status(404).json({ error: error.message });
        }
    }
    // ==================== AUDIT LOGS ====================
    async getAuditLogs(req, res) {
        try {
            const filters = {
                merchantId: req.query.merchantId,
                userId: req.query.userId,
                action: req.query.action,
                startDate: req.query.startDate
                    ? new Date(req.query.startDate)
                    : undefined,
                endDate: req.query.endDate
                    ? new Date(req.query.endDate)
                    : undefined,
                limit: parseInt(req.query.limit) || 50,
                offset: parseInt(req.query.offset) || 0,
            };
            const result = await this.adminService.getAuditLogs(filters);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    // ==================== FEE REVENUE ====================
    async getPlatformRevenue(req, res) {
        try {
            const rawEnv = req.query.environment?.toUpperCase();
            const environment = rawEnv === "LIVE" || rawEnv === "TEST" ? rawEnv : undefined;
            const filters = {
                environment: environment,
                startDate: req.query.startDate
                    ? new Date(req.query.startDate)
                    : undefined,
                endDate: req.query.endDate
                    ? new Date(req.query.endDate)
                    : undefined,
            };
            const result = await this.adminService.getPlatformRevenue(filters);
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getAdyenEmergencyRefunds(req, res) {
        try {
            const result = await this.adminService.getAdyenEmergencyRefunds({
                limit: parseInt(req.query.limit) || 50,
                offset: parseInt(req.query.offset) || 0,
            });
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
    async getStuckProviderRefunds(req, res) {
        try {
            const result = await this.adminService.getStuckProviderRefunds({
                provider: req.query.provider,
                olderThanMinutes: req.query.olderThanMinutes
                    ? parseInt(req.query.olderThanMinutes)
                    : undefined,
                limit: req.query.limit
                    ? parseInt(req.query.limit)
                    : undefined,
            });
            return res.json(result);
        }
        catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
}
exports.AdminController = AdminController;
