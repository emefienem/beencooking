import { Request, Response, Router } from "express";
import bcrypt from "bcrypt";
import { AdminService } from "../service/admin";
import { AdminAuthService } from "../service/admin.auth.service";
import { ShardRouter } from "@shared/database/shard-router";
import { RedisClient } from "@shared/database/redis";
import {
  createAdminAuthMiddleware,
  createRequirePermission,
} from "../middleware/admin.auth.middleware";
import { GlobalPrisma } from "@shared/database/global-prisma";
import { AuditLogger, Logger } from "@shared/logger/logger";
import {
  AdminRole,
  Currency,
  DisputeStatus,
  PaymentProvider,
  SupportedCountry,
} from "@shared/generated/prisma";
import { AdminEnvironmentFilter } from "../types/admin.types";
import { DisputeService } from "@shared/domain/payments/dispute.service";
import { PaymentEventService } from "@shared/domain/payments/payment.event.service";
import { PaymentProviderRegistry } from "@shared/domain/payments/providers/payment-provider.registry";

export class AdminController {
  public router: Router;

  private adminAuthMiddleware: any;
  private requirePermission: any;
  constructor(
    private shardRouter: ShardRouter,
    private redisClient: RedisClient,
    private adminService: AdminService,
    private disputeService: DisputeService,
    private eventService: PaymentEventService,
    private adminAuthService: AdminAuthService,
    private providerRegistry: PaymentProviderRegistry,
  ) {
    this.router = Router();
    this.adminAuthMiddleware = createAdminAuthMiddleware(redisClient);
    this.requirePermission = createRequirePermission(redisClient);

    this.initializeRoutes();
  }
  private initializeRoutes(): void {
    // ==================== ADMIN AUTH ROUTES ====================
    this.router.post("/auth/login", this.login.bind(this));
    this.router.post("/auth/verify-2fa", this.verifyTwoFactor.bind(this));
    this.router.post(
      "/auth/logout",
      this.adminAuthMiddleware,
      this.logout.bind(this),
    );
    this.router.post(
      "/auth/setup-2fa",
      this.adminAuthMiddleware,
      this.setup2FA.bind(this),
    );
    this.router.post(
      "/auth/confirm-2fa",
      this.adminAuthMiddleware,
      this.confirm2FA.bind(this),
    );
    this.router.get(
      "/auth/profile",
      this.adminAuthMiddleware,
      this.getProfile.bind(this),
    );

    // ==================== SYSTEM MANAGEMENT ====================
    this.router.get(
      "/system/health",
      this.adminAuthMiddleware,
      this.requirePermission("canViewAuditLogs"),
      this.getSystemHealth.bind(this),
    );
    this.router.post(
      "/system/maintenance",
      this.adminAuthMiddleware,
      this.requirePermission("canToggleSystemFeatures"),
      this.toggleMaintenanceMode.bind(this),
    );
    this.router.post(
      "/system/payments",
      this.adminAuthMiddleware,
      this.requirePermission("canToggleSystemFeatures"),
      this.togglePayments.bind(this),
    );
    this.router.post(
      "/system/risk-engine",
      this.adminAuthMiddleware,
      this.requirePermission("canToggleSystemFeatures"),
      this.toggleRiskEngine.bind(this),
    );
    this.router.post(
      "/system/webhooks",
      this.adminAuthMiddleware,
      this.requirePermission("canToggleSystemFeatures"),
      this.toggleWebhooks.bind(this),
    );
    this.router.get(
      "/system/providers",
      this.adminAuthMiddleware,
      this.requirePermission("canToggleSystemFeatures"),
      this.getProviderStatus.bind(this),
    );
    this.router.post(
      "/system/providers/:provider/toggle",
      this.adminAuthMiddleware,
      this.requirePermission("canToggleSystemFeatures"),
      this.toggleProvider.bind(this),
    );

    // ==================== MERCHANT MANAGEMENT ====================
    this.router.get(
      "/merchants",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.searchMerchants.bind(this),
    );
    this.router.get(
      "/merchants/:merchantId/profile",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getMerchantProfile.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/suspend",
      this.adminAuthMiddleware,
      this.requirePermission("canSuspendMerchants"),
      this.suspendMerchant.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/unsuspend",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyMerchants"),
      this.unsuspendMerchant.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/deactivate-owner",
      this.adminAuthMiddleware,
      this.requirePermission("canDeactivateMerchants"),
      this.deactivateMerchantOwner.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/reactivate-owner",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyMerchants"),
      this.reactivateMerchantOwner.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/flag-high-risk",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyRiskEngine"),
      this.flagMerchantHighRisk.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/unflag-high-risk",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyRiskEngine"),
      this.unflagMerchantHighRisk.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/payouts/hold",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyMerchants"),
      this.setPayoutHold.bind(this),
    );
    this.router.get(
      "/disputes/queue",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getDisputeQueue.bind(this),
    );
    this.router.get(
      "/disputes/:disputeId",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getDisputeDetails.bind(this),
    );
    this.router.post(
      "/disputes/:disputeId/start-review",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyRiskEngine"),
      this.startDisputeReview.bind(this),
    );
    this.router.post(
      "/disputes/:disputeId/resolve",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyRiskEngine"),
      this.resolveDisputeAdmin.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/kyc/approve",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyMerchants"),
      this.approveKYC.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/kyc/reject",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyMerchants"),
      this.rejectKYC.bind(this),
    );
    this.router.post(
      "/merchants/:merchantId/kyc/revoke",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyMerchants"),
      this.revokeKYC.bind(this),
    );

    // ==================== COMPLIANCE OVERVIEW ====================
    this.router.get(
      "/compliance/overview",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getComplianceOverview.bind(this),
    );
    this.router.get(
      "/compliance/restricted-merchants",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getRestrictedMerchants.bind(this),
    );

    // ==================== KYC ====================
    this.router.get(
      "/kyc/queue",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getKYCQueue.bind(this),
    );
    this.router.get(
      "/kyc/:merchantId/details",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getKYCSubmissionDetails.bind(this),
    );

    // ==================== TRANSACTION OVERSIGHT ====================
    this.router.get(
      "/transactions",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.searchTransactions.bind(this),
    );
    this.router.get(
      "/transactions/:transactionId",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getTransactionDetails.bind(this),
    );
    this.router.post(
      "/transactions/:transactionId/notes",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.addTransactionNote.bind(this),
    );
    this.router.post(
      "/transactions/:transactionId/mark-fraud",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyRiskEngine"),
      this.markTransactionFraud.bind(this),
    );

    // ==================== RISK ENGINE ====================
    this.router.get(
      "/risk/config",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyRiskEngine"),
      this.getRiskEngineConfig.bind(this),
    );
    this.router.put(
      "/risk/config/update",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyRiskEngine"),
      this.updateRiskEngineConfig.bind(this),
    );
    this.router.get(
      "/risk/distribution",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getRiskDistribution.bind(this),
    );
    this.router.get(
      "/risk/top-signals",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getTopRiskSignals.bind(this),
    );

    // ==================== WEBHOOKS ====================
    this.router.get(
      "/webhooks/stats",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getWebhookStats.bind(this),
    );
    this.router.post(
      "/webhooks/:webhookId/retry",
      this.adminAuthMiddleware,
      this.requirePermission("canToggleSystemFeatures"),
      this.retryWebhook.bind(this),
    );
    this.router.post(
      "/webhooks/merchants/:merchantId/pause",
      this.adminAuthMiddleware,
      this.requirePermission("canModifyMerchants"),
      this.pauseMerchantWebhooks.bind(this),
    );

    // ==================== AUDIT LOGS ====================
    this.router.get(
      "/audit-logs",
      this.adminAuthMiddleware,
      this.requirePermission("canViewAuditLogs"),
      this.getAuditLogs.bind(this),
    );

    // ==================== FEE REVENUE ====================
    this.router.get(
      "/revenue/summary",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"), // same note as before re: dedicated permission
      this.getPlatformRevenue.bind(this),
    );

    // ==================== ADMIN MANAGEMENT ====================
    this.router.get(
      "/admins",
      this.adminAuthMiddleware,
      this.requirePermission("canManageAdmins"),
      this.getAllAdmins.bind(this),
    );
    this.router.post(
      "/admins",
      this.adminAuthMiddleware,
      this.requirePermission("canManageAdmins"),
      this.createAdmin.bind(this),
    );
    this.router.put(
      "/admins/:adminId/role",
      this.adminAuthMiddleware,
      this.requirePermission("canManageAdmins"),
      this.updateAdminRole.bind(this),
    );
    this.router.delete(
      "/admins/:adminId",
      this.adminAuthMiddleware,
      this.requirePermission("canManageAdmins"),
      this.deactivateAdmin.bind(this),
    );

    // ==================== IP ALLOWLIST MANAGEMENT ====================
    // this.router.get(
    //   "/ip-allowlist",
    //   this.adminAuthMiddleware,
    //   this.requirePermission("canManageAdmins"),
    //   this.getIPAllowlist.bind(this)
    // );
    this.router.post(
      "/ip-allowlist",
      this.adminAuthMiddleware,
      this.requirePermission("canManageAdmins"),
      this.addIPToAllowlist.bind(this),
    );
    this.router.delete(
      "/ip-allowlist/:ipAddress",
      this.adminAuthMiddleware,
      this.requirePermission("canManageAdmins"),
      this.removeIPFromAllowlist.bind(this),
    );

    // ==================== EMERGENCY CONTROLS ====================
    this.router.post(
      "/emergency/activate",
      this.adminAuthMiddleware,
      this.requirePermission("canToggleSystemFeatures"),
      this.activateGlobalKillSwitch.bind(this),
    );
    this.router.post(
      "/emergency/deactivate",
      this.adminAuthMiddleware,
      this.requirePermission("canToggleSystemFeatures"),
      this.deactivateGlobalKillSwitch.bind(this),
    );

    this.router.get(
      "/v1/early-access",
      this.adminAuthMiddleware,
      this.getEarlyAccessRequests.bind(this),
    );

    this.router.get(
      "/v1/early-access/stats",
      this.adminAuthMiddleware,
      this.getEarlyAccessStats.bind(this),
    );

    this.router.get(
      "/v1/early-access/export",
      this.adminAuthMiddleware,
      this.exportEarlyAccessRequests.bind(this),
    );

    this.router.get(
      "/disputes/adyen-emergency-refunds",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getAdyenEmergencyRefunds.bind(this),
    );

    this.router.get(
      "/refunds/stuck",
      this.adminAuthMiddleware,
      this.requirePermission("canViewTransactions"),
      this.getStuckProviderRefunds.bind(this),
    );
  }

  // ==================== ADMIN AUTH SERVICE ====================
  private async getAllAdmins(req: Request, res: Response) {
    try {
      const admins = await GlobalPrisma.globalUser.findMany({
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
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async createAdmin(req: Request, res: Response) {
    try {
      const { email, password, role } = req.body;
      const admin = (req as any).admin;

      if (!email || !password || !role) {
        return res
          .status(400)
          .json({ error: "Email, password, and role are required" });
      }

      // Check if email already exists
      const existingUser = await GlobalPrisma.globalUser.findUnique({
        where: { email },
      });

      if (existingUser) {
        return res.status(400).json({ error: "Email already exists" });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 12);

      const userId = crypto.randomUUID();
      // Create admin user
      const newAdmin = await GlobalPrisma.globalUser.create({
        data: {
          id: userId,
          email,
          passwordHash: hashedPassword,
          role: "ADMIN",
          country: SupportedCountry.IT, // Default country
          defaultCurrency: Currency.EUR,
          isActive: true,
          shardKey: "global", // Admin users are in global shard
          adminProfile: {
            create: {
              role: role as AdminRole,
              isActive: true,
            },
          },
        },
        include: {
          adminProfile: true,
        },
      });

      AuditLogger.audit("admin.created", {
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
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async updateAdminRole(req: Request, res: Response) {
    try {
      const { adminId } = req.params;
      const { role, reason } = req.body;
      const admin = (req as any).admin;

      if (!role) {
        return res.status(400).json({ error: "Role is required" });
      }

      await this.adminAuthService.setAdminRole(
        adminId,
        role as AdminRole,
        admin.adminId,
        reason,
      );

      return res.json({ message: "Admin role updated successfully" });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async deactivateAdmin(req: Request, res: Response) {
    try {
      const { adminId } = req.params;
      const admin = (req as any).admin;

      // Cannot deactivate self
      if (adminId === admin.adminId) {
        return res.status(400).json({ error: "Cannot deactivate yourself" });
      }

      await GlobalPrisma.$transaction([
        GlobalPrisma.globalUser.update({
          where: { id: adminId },
          data: { isActive: false },
        }),
        GlobalPrisma.adminProfile.update({
          where: { userId: adminId },
          data: { isActive: false },
        }),
      ]);

      // Delete all active sessions
      await GlobalPrisma.adminSession.deleteMany({
        where: { userId: adminId },
      });

      AuditLogger.audit("admin.deactivated", {
        actor: admin.adminId,
        actorType: "ADMIN",
        userId: adminId,
      });

      return res.json({ message: "Admin deactivated successfully" });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;
      const ipAddress =
        (req.headers["x-forwarded-for"] as string)?.split(",")[0] ||
        req.socket.remoteAddress ||
        "";

      if (!email || !password) {
        return res.status(400).json({ error: "Email and password required" });
      }

      const result = await this.adminAuthService.login(
        email,
        password,
        ipAddress,
      );

      return res.json(result);
    } catch (error: any) {
      return res.status(401).json({ error: error.message });
    }
  }

  private async verifyTwoFactor(req: Request, res: Response) {
    try {
      const { tempToken, code } = req.body;

      if (!tempToken || !code) {
        return res.status(400).json({ error: "Temp token and code required" });
      }

      const sessionToken = await this.adminAuthService.verifyTwoFactor(
        tempToken,
        code,
      );

      return res.json({ sessionToken });
    } catch (error: any) {
      return res.status(401).json({ error: error.message });
    }
  }

  private async logout(req: Request, res: Response) {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.substring(7);

      if (token) {
        await this.adminAuthService.logout(token);
      }

      return res.json({ message: "Logged out successfully" });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async setup2FA(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const result = await this.adminAuthService.setup2FA(admin.adminId);
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async confirm2FA(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { code } = req.body;

      if (!code) {
        return res.status(400).json({ error: "Code required" });
      }

      const success = await this.adminAuthService.confirm2FA(
        admin.adminId,
        code,
      );

      if (!success) {
        return res.status(400).json({ error: "Invalid code" });
      }

      return res.json({ message: "2FA enabled successfully" });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getProfile(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const permissions = this.adminAuthService.getPermissions(admin.role);

      return res.json({
        adminId: admin.adminId,
        email: admin.email,
        role: admin.role,
        permissions,
        twoFactorEnabled: admin.twoFactorVerified,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== IP ALLOWLIST METHODS ====================
  private async addIPToAllowlist(req: Request, res: Response) {
    try {
      const { ipAddress } = req.body;
      const admin = (req as any).admin;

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
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async removeIPFromAllowlist(req: Request, res: Response) {
    try {
      const { ipAddress } = req.params;
      const admin = (req as any).admin;

      await this.adminAuthService.removeIPFromAllowlist(
        ipAddress,
        admin.adminId,
      );

      return res.json({ message: "IP address removed from allowlist" });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== EMERGENCY CONTROLS ====================
  private async activateGlobalKillSwitch(req: Request, res: Response) {
    try {
      const { reason } = req.body;
      const admin = (req as any).admin;

      if (!reason) {
        return res.status(400).json({ error: "Reason is required" });
      }

      await this.adminService.activateGlobalKillSwitch(reason, admin.adminId);

      return res.json({
        message: "Global kill switch activated",
        activatedBy: admin.email,
        reason,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async deactivateGlobalKillSwitch(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      await this.adminService.deactivateGlobalKillSwitch(admin.adminId);

      return res.json({
        message: "Global kill switch deactivated",
        deactivatedBy: admin.email,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== ADMIN  SERVICE ====================
  private async getSystemHealth(req: Request, res: Response) {
    try {
      const health = await this.adminService.getSystemHealth();
      return res.json(health);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getEarlyAccessRequests(req: Request, res: Response) {
    try {
      const filters = {
        role: req.query.role as string | undefined,
        country: req.query.country as string | undefined,
        search: req.query.search as string | undefined,
        startDate: req.query.startDate
          ? new Date(req.query.startDate as string)
          : undefined,
        endDate: req.query.endDate
          ? new Date(req.query.endDate as string)
          : undefined,
        limit: req.query.limit ? Number(req.query.limit) : 50,
        offset: req.query.offset ? Number(req.query.offset) : 0,
      };

      const result = await this.adminService.getEarlyAccessRequests(filters);
      res.json(result);
    } catch (error: any) {
      Logger.error("Failed to fetch early access requests", { error });
      res.status(500).json({ error: error.message });
    }
  }

  private async getEarlyAccessStats(req: Request, res: Response) {
    try {
      const stats = await this.adminService.getEarlyAccessStats();
      res.json(stats);
    } catch (error: any) {
      Logger.error("Failed to fetch early access stats", { error });
      res.status(500).json({ error: error.message });
    }
  }

  private async exportEarlyAccessRequests(req: Request, res: Response) {
    try {
      const filters = {
        role: req.query.role as string | undefined,
        country: req.query.country as string | undefined,
        startDate: req.query.startDate
          ? new Date(req.query.startDate as string)
          : undefined,
        endDate: req.query.endDate
          ? new Date(req.query.endDate as string)
          : undefined,
      };

      const { headers, rows } =
        await this.adminService.exportEarlyAccessRequests(filters);

      const csv = [
        headers.join(","),
        ...rows.map((row) =>
          row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(","),
        ),
      ].join("\n");

      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="early-access-${Date.now()}.csv"`,
      );
      res.send(csv);
    } catch (error: any) {
      Logger.error("Failed to export early access requests", { error });
      res.status(500).json({ error: error.message });
    }
  }

  private async toggleMaintenanceMode(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { enabled } = req.body;

      if (typeof enabled !== "boolean") {
        return res.status(400).json({ error: "enabled must be boolean" });
      }

      const result = await this.adminService.toggleMaintenanceMode(
        enabled,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async togglePayments(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { enabled } = req.body;

      const result = await this.adminService.togglePayments(
        enabled,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async toggleRiskEngine(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { enabled } = req.body;

      const result = await this.adminService.toggleRiskEngine(
        enabled,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async toggleWebhooks(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { enabled } = req.body;

      const result = await this.adminService.toggleWebhooks(
        enabled,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getProviderStatus(req: Request, res: Response) {
    try {
      const result = await this.adminService.getProviderStatus();
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async toggleProvider(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const provider = req.params.provider?.toUpperCase() as PaymentProvider;
      const { enabled } = req.body;

      if (!["STRIPE", "ADYEN"].includes(provider)) {
        return res.status(400).json({ error: "Unknown provider" });
      }
      if (typeof enabled !== "boolean") {
        return res.status(400).json({ error: "enabled must be boolean" });
      }

      const result = await this.adminService.toggleProvider(
        provider,
        enabled,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== MERCHANT MANAGEMENT ====================
  private async searchMerchants(req: Request, res: Response) {
    try {
      const filters = {
        name: req.query.name as string,
        email: req.query.email as string,
        merchantId: req.query.merchantId as string,
        status: req.query.status as any,
        kycStatus: req.query.kycStatus as string,
        tier: req.query.tier as any,
        limit: parseInt(req.query.limit as string) || 50,
        offset: parseInt(req.query.offset as string) || 0,
      };

      const merchants = await this.adminService.searchMerchants(filters);
      return res.json(merchants);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getMerchantProfile(req: Request, res: Response) {
    try {
      const { merchantId } = req.params;
      const profile = await this.adminService.getMerchantProfile(merchantId);
      return res.json(profile);
    } catch (error: any) {
      return res.status(404).json({ error: error.message });
    }
  }

  private async suspendMerchant(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;
      const { reason } = req.body;

      if (!reason) {
        return res.status(400).json({ error: "Reason required" });
      }

      const result = await this.adminService.suspendMerchant(
        merchantId,
        reason,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async unsuspendMerchant(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;

      const result = await this.adminService.unsuspendMerchant(
        merchantId,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async deactivateMerchantOwner(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;
      const { reason } = req.body;

      if (!reason) {
        return res.status(400).json({ error: "Reason required" });
      }

      const result = await this.adminService.deactivateMerchantOwner(
        merchantId,
        reason,
        admin.adminId,
      );

      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async reactivateMerchantOwner(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;

      const result = await this.adminService.reactivateMerchantOwner(
        merchantId,
        admin.adminId,
      );

      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async flagMerchantHighRisk(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;
      const { reason, holdPayouts } = req.body;

      if (!reason) return res.status(400).json({ error: "Reason required" });

      const result = await this.adminService.flagMerchantHighRisk(
        merchantId,
        admin.adminId,
        reason,
        holdPayouts !== false,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async unflagMerchantHighRisk(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;
      const { reason } = req.body;

      if (!reason) return res.status(400).json({ error: "Reason required" });

      const result = await this.adminService.unflagMerchantHighRisk(
        merchantId,
        admin.adminId,
        reason,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async setPayoutHold(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;
      const { held, reason } = req.body;

      if (typeof held !== "boolean") {
        return res.status(400).json({ error: "held must be boolean" });
      }

      const result = await this.adminService.setMerchantPayoutHold(
        merchantId,
        admin.adminId,
        held,
        reason,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getDisputeQueue(req: Request, res: Response) {
    try {
      const status = req.query.status as
        "OPEN" | "RESPONSE_SUBMITTED" | "UNDER_REVIEW" | undefined;

      const environment = req.query.environment as "LIVE" | "TEST";

      const limit = parseInt(req.query.limit as string) || 50;
      const offset = parseInt(req.query.offset as string) || 0;
      const result = await this.adminService.getDisputeQueue({
        status,
        environment,
        limit,
        offset,
      });
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getDisputeDetails(req: Request, res: Response) {
    try {
      const result = await this.adminService.getDisputeDetails(
        req.params.disputeId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(404).json({ error: error.message });
    }
  }

  private async startDisputeReview(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const result = await this.adminService.startDisputeReview(
        req.params.disputeId,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  private async resolveDisputeAdmin(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { outcome } = req.body;

      if (
        !outcome ||
        ![DisputeStatus.MERCHANT_WON, DisputeStatus.CUSTOMER_WON].includes(
          outcome,
        )
      ) {
        return res.status(400).json({ error: "Valid outcome is required" });
      }

      const result = await this.adminService.resolveDispute(
        req.params.disputeId,
        outcome,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  private async getComplianceOverview(req: Request, res: Response) {
    try {
      const overview = await this.adminService.getComplianceOverview();
      return res.json(overview);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getRestrictedMerchants(req: Request, res: Response) {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const offset = parseInt(req.query.offset as string) || 0;
      const result = await this.adminService.getRestrictedMerchants({
        limit,
        offset,
      });
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== TRANSACTION OVERSIGHT ====================
  private async searchTransactions(req: Request, res: Response) {
    try {
      const rawEnv = (req.query.environment as string)?.toUpperCase();

      const environment: AdminEnvironmentFilter =
        rawEnv === "LIVE" || rawEnv === "TEST" || rawEnv === "ALL"
          ? rawEnv
          : "LIVE";

      const filters = {
        merchantId: req.query.merchantId as string,
        riskScore:
          req.query.riskScoreMin || req.query.riskScoreMax
            ? {
                min: req.query.riskScoreMin
                  ? parseInt(req.query.riskScoreMin as string)
                  : undefined,
                max: req.query.riskScoreMax
                  ? parseInt(req.query.riskScoreMax as string)
                  : undefined,
              }
            : undefined,
        amount:
          req.query.amountMin || req.query.amountMax
            ? {
                min: req.query.amountMin
                  ? parseFloat(req.query.amountMin as string)
                  : undefined,
                max: req.query.amountMax
                  ? parseFloat(req.query.amountMax as string)
                  : undefined,
              }
            : undefined,
        country: req.query.country as string,
        decision: req.query.decision as any,
        status: req.query.status as any,
        environment,
        startDate: req.query.startDate
          ? new Date(req.query.startDate as string)
          : undefined,
        endDate: req.query.endDate
          ? new Date(req.query.endDate as string)
          : undefined,
        limit: parseInt(req.query.limit as string) || 50,
        offset: parseInt(req.query.offset as string) || 0,
      };

      const result = await this.adminService.searchTransactions(filters);
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getTransactionDetails(req: Request, res: Response) {
    try {
      const { transactionId } = req.params;
      const details =
        await this.adminService.getTransactionDetails(transactionId);
      return res.json(details);
    } catch (error: any) {
      return res.status(404).json({ error: error.message });
    }
  }

  private async addTransactionNote(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { transactionId } = req.params;
      const { note } = req.body;

      if (!note) {
        return res.status(400).json({ error: "Note required" });
      }

      const result = await this.adminService.addTransactionNote(
        transactionId,
        note,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async markTransactionFraud(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { transactionId } = req.params;
      const { isFraud } = req.body;

      if (typeof isFraud !== "boolean") {
        return res.status(400).json({ error: "isFraud must be boolean" });
      }

      const result = await this.adminService.markTransactionFraud(
        transactionId,
        isFraud,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== RISK ENGINE ====================
  private async getRiskEngineConfig(req: Request, res: Response) {
    try {
      const config = await this.adminService.getRiskEngineConfig();
      return res.json(config);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async updateRiskEngineConfig(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const config = req.body;

      const updated = await this.adminService.updateRiskEngineConfig(
        config,
        admin.adminId,
      );
      return res.json(updated);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getRiskDistribution(req: Request, res: Response) {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const distribution = await this.adminService.getRiskDistribution(days);
      return res.json(distribution);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getTopRiskSignals(req: Request, res: Response) {
    try {
      const days = parseInt(req.query.days as string) || 7;
      const signals = await this.adminService.getTopRiskSignals(days);
      return res.json(signals);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== WEBHOOKS ====================
  private async getWebhookStats(req: Request, res: Response) {
    try {
      const merchantId = req.query.merchantId as string;
      const stats = await this.adminService.getWebhookStats(merchantId);
      return res.json(stats);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async retryWebhook(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { webhookId } = req.params;

      const result = await this.adminService.retryWebhook(
        webhookId,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async pauseMerchantWebhooks(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;

      const result = await this.adminService.pauseMerchantWebhooks(
        merchantId,
        admin.adminId,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async approveKYC(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;
      const { limitedLive, reviewNotes } = req.body;

      const result = await this.adminService.approveKYC(
        merchantId,
        admin.adminId,
        Boolean(limitedLive),
        reviewNotes,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async rejectKYC(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;
      const { reason } = req.body;

      if (!reason) {
        return res.status(400).json({ error: "Reason required" });
      }

      const result = await this.adminService.rejectKYC(
        merchantId,
        admin.adminId,
        reason,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async revokeKYC(req: Request, res: Response) {
    try {
      const admin = (req as any).admin;
      const { merchantId } = req.params;
      const { reason } = req.body;

      if (!reason) {
        return res.status(400).json({ error: "Reason required" });
      }

      const result = await this.adminService.revokeKYC(
        merchantId,
        admin.adminId,
        reason,
      );
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getKYCQueue(req: Request, res: Response) {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const offset = parseInt(req.query.offset as string) || 0;
      const result = await this.adminService.getKYCQueue({ limit, offset });
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getKYCSubmissionDetails(req: Request, res: Response) {
    try {
      const { merchantId } = req.params;
      const result =
        await this.adminService.getKYCSubmissionDetails(merchantId);
      return res.json(result);
    } catch (error: any) {
      return res.status(404).json({ error: error.message });
    }
  }

  // ==================== AUDIT LOGS ====================
  private async getAuditLogs(req: Request, res: Response) {
    try {
      const filters = {
        merchantId: req.query.merchantId as string,
        userId: req.query.userId as string,
        action: req.query.action as string,
        startDate: req.query.startDate
          ? new Date(req.query.startDate as string)
          : undefined,
        endDate: req.query.endDate
          ? new Date(req.query.endDate as string)
          : undefined,
        limit: parseInt(req.query.limit as string) || 50,
        offset: parseInt(req.query.offset as string) || 0,
      };

      const result = await this.adminService.getAuditLogs(filters);
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== FEE REVENUE ====================
  private async getPlatformRevenue(req: Request, res: Response) {
    try {
      const rawEnv = (req.query.environment as string)?.toUpperCase();
      const environment =
        rawEnv === "LIVE" || rawEnv === "TEST" ? rawEnv : undefined;

      const filters = {
        environment: environment as "LIVE" | "TEST" | undefined,
        startDate: req.query.startDate
          ? new Date(req.query.startDate as string)
          : undefined,
        endDate: req.query.endDate
          ? new Date(req.query.endDate as string)
          : undefined,
      };

      const result = await this.adminService.getPlatformRevenue(filters);
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getAdyenEmergencyRefunds(req: Request, res: Response) {
    try {
      const result = await this.adminService.getAdyenEmergencyRefunds({
        limit: parseInt(req.query.limit as string) || 50,
        offset: parseInt(req.query.offset as string) || 0,
      });
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  private async getStuckProviderRefunds(req: Request, res: Response) {
    try {
      const result = await this.adminService.getStuckProviderRefunds({
        provider: req.query.provider as PaymentProvider | undefined,
        olderThanMinutes: req.query.olderThanMinutes
          ? parseInt(req.query.olderThanMinutes as string)
          : undefined,
        limit: req.query.limit
          ? parseInt(req.query.limit as string)
          : undefined,
      });
      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
}
