// backend/services/admin/src/service/admin.auth.service.ts
import crypto from "crypto";
import bcrypt from "bcrypt";
import speakeasy from "speakeasy";
import { GlobalPrisma } from "@shared/database/global-prisma";
import { RedisClient } from "@shared/database/redis";
import { AuditLogger, SecurityLogger } from "@shared/logger/logger";
import { AdminRole, UserRole } from "@shared/generated/prisma";
import { AdminPermissions, AdminSession } from "../types/admin.types";

export class AdminAuthService {
  private readonly SESSION_EXPIRY = 60 * 60 * 8; // 8 hours
  private readonly MAX_LOGIN_ATTEMPTS = 5;
  private readonly LOCKOUT_DURATION = 30 * 60; // 30 minutes

  constructor(private redis: RedisClient) {}

  // ==================== TOKEN HELPERS ====================
  private hashToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  private generateToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString("hex");
  }

  // ==================== PERMISSIONS ====================
  getPermissions(role: AdminRole): AdminPermissions {
    switch (role) {
      case AdminRole.SUPER_ADMIN:
        return {
          canViewTransactions: true,
          canModifyMerchants: true,
          canSuspendMerchants: true,
          canDeactivateMerchants: true,
          canModifyRiskEngine: true,
          canViewAuditLogs: true,
          canManageAdmins: true,
          canToggleSystemFeatures: true,
        };
      case AdminRole.RISK_OPS:
        return {
          canViewTransactions: true,
          canModifyMerchants: true,
          canSuspendMerchants: true,
          canDeactivateMerchants: true,
          canModifyRiskEngine: true,
          canViewAuditLogs: true,
          canManageAdmins: false,
          canToggleSystemFeatures: false,
        };
      case AdminRole.SUPPORT:
        return {
          canViewTransactions: true,
          canModifyMerchants: false,
          canSuspendMerchants: false,
          canDeactivateMerchants: false,
          canModifyRiskEngine: false,
          canViewAuditLogs: true,
          canManageAdmins: false,
          canToggleSystemFeatures: false,
        };
      default:
        return {
          canViewTransactions: false,
          canModifyMerchants: false,
          canSuspendMerchants: false,
          canDeactivateMerchants: false,
          canModifyRiskEngine: false,
          canViewAuditLogs: false,
          canManageAdmins: false,
          canToggleSystemFeatures: false,
        };
    }
  }

  // ==================== LOGIN ====================
  async login(
    email: string,
    password: string,
    ipAddress: string
  ): Promise<{
    requiresTwoFactor: boolean;
    sessionToken?: string;
    tempToken?: string;
  }> {
    if (await this.isLoginLocked(email)) {
      throw new Error("Account temporarily locked");
    }

    const user = await GlobalPrisma.globalUser.findUnique({
      where: { email },
      include: { adminProfile: true },
    });

    if (!user || user.role !== UserRole.ADMIN) {
      await this.handleFailedLogin(email, ipAddress);
      throw new Error("Invalid credentials");
    }

    if (!user.isActive || !user.adminProfile?.isActive) {
      throw new Error("Admin account inactive");
    }

    if (!(await this.checkIPAllowlist(ipAddress))) {
      SecurityLogger.suspiciousActivity("Admin IP blocked", {
        email,
        ipAddress,
      });
      throw new Error("Access denied");
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);

    if (!passwordValid) {
      await this.handleFailedLogin(email, ipAddress);
      throw new Error("Invalid credentials");
    }

    await this.resetFailedAttempts(user.id, email);

    if (user.twoFactorEnabled) {
      const tempToken = this.generateToken();
      const tokenHash = this.hashToken(tempToken);

      await GlobalPrisma.adminTwoFactorTemp.create({
        data: {
          token: tokenHash,
          userId: user.id,
          ipAddress,
          expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        },
      });

      return { requiresTwoFactor: true, tempToken };
    }

    const sessionToken = await this.createSession(
      user.id,
      email,
      user.adminProfile.role,
      ipAddress,
      true
    );

    AuditLogger.audit("admin.login.success", {
      actor: email,
      actorType: "ADMIN",
      userId: user.id,
    });

    return { requiresTwoFactor: false, sessionToken };
  }

  // ==================== 2FA ====================
  async verifyTwoFactor(tempToken: string, code: string): Promise<string> {
    const tokenHash = this.hashToken(tempToken);

    const temp = await GlobalPrisma.adminTwoFactorTemp.findUnique({
      where: { token: tokenHash },
      include: { user: true },
    });

    if (!temp || temp.expiresAt < new Date()) {
      throw new Error("Invalid or expired 2FA token");
    }

    await GlobalPrisma.adminTwoFactorTemp.delete({
      where: { token: tokenHash },
    });

    let userId = temp.userId;
    let email = temp.user.email;
    let ipAddress = temp.ipAddress;

    const user = await GlobalPrisma.globalUser.findUnique({
      where: { id: userId },
      include: { adminProfile: true },
    });

    if (!user || !user.twoFactorSecret) {
      throw new Error("Two-factor authentication not configured");
    }
    const verified = speakeasy.totp.verify({
      secret: temp.user.twoFactorSecret!,
      encoding: "base32",
      token: code,
      window: 2,
    });

    if (!verified) {
      SecurityLogger.suspiciousActivity("Invalid 2FA code attempt", {
        email,
        ipAddress,
      });
      throw new Error("Invalid 2FA code");
    }

    return this.createSession(
      userId,
      email,
      user.adminProfile!.role,
      temp.ipAddress,
      true
    );
  }

  // ==================== SESSION ====================
  private async createSession(
    userId: string,
    email: string,
    role: AdminRole,
    ipAddress: string,
    twoFactorVerified: boolean
  ): Promise<string> {
    const rawToken = this.generateToken();
    const tokenHash = this.hashToken(rawToken);

    const expiresAt = new Date(Date.now() + this.SESSION_EXPIRY * 1000);

    await GlobalPrisma.adminSession.create({
      data: {
        sessionToken: tokenHash,
        userId,
        expiresAt,
        ipAddress,
        twoFactorVerified,
      },
    });

    const session: AdminSession = {
      adminId: userId,
      email,
      role,
      sessionToken: rawToken,
      expiresAt,
      ipAddress,
      twoFactorVerified,
    };

    await this.redis.set(
      `admin:session:${tokenHash}`,
      JSON.stringify(session),
      this.SESSION_EXPIRY
    );

    return rawToken;
  }

  async verifySession(token: string): Promise<AdminSession | null> {
    if (await this.isAdminSystemDisabled()) return null;

    const tokenHash = this.hashToken(token);

    const cached = await this.redis.get(`admin:session:${tokenHash}`);

    if (cached) return JSON.parse(cached);

    const dbSession = await GlobalPrisma.adminSession.findUnique({
      where: { sessionToken: tokenHash },
      include: {
        user: { include: { adminProfile: true } },
      },
    });

    if (!dbSession || dbSession.expiresAt < new Date()) {
      return null;
    }

    const session: AdminSession = {
      adminId: dbSession.userId,
      email: dbSession.user.email,
      role: dbSession.user.adminProfile!.role,
      sessionToken: token,
      expiresAt: dbSession.expiresAt,
      ipAddress: dbSession.ipAddress,
      twoFactorVerified: dbSession.twoFactorVerified,
    };

    await this.redis.set(
      `admin:session:${tokenHash}`,
      JSON.stringify(session),
      this.SESSION_EXPIRY
    );

    return session;
  }

  async logout(token: string) {
    const tokenHash = this.hashToken(token);
    await GlobalPrisma.adminSession.deleteMany({
      where: { sessionToken: tokenHash },
    });
    await this.redis.del(`admin:session:${tokenHash}`);
  }

  // ==================== LOCKOUT ====================
  private async isLoginLocked(email: string): Promise<boolean> {
    const user = await GlobalPrisma.globalUser.findUnique({
      where: { email },
      select: {
        adminProfile: { select: { lockedUntil: true } },
      },
    });

    return (
      !!user?.adminProfile?.lockedUntil &&
      user.adminProfile.lockedUntil > new Date()
    );
  }

  private async handleFailedLogin(email: string, ipAddress: string) {
    const user = await GlobalPrisma.globalUser.findUnique({
      where: { email },
      include: { adminProfile: true },
    });

    if (!user?.adminProfile) return;

    const attempts = user.adminProfile.failedLoginAttempts + 1;

    const update: any = { failedLoginAttempts: attempts };

    if (attempts >= this.MAX_LOGIN_ATTEMPTS) {
      update.lockedUntil = new Date(Date.now() + this.LOCKOUT_DURATION * 1000);
    }

    await GlobalPrisma.adminProfile.update({
      where: { userId: user.id },
      data: update,
    });

    SecurityLogger.suspiciousActivity("Admin login failed", {
      email,
      ipAddress,
      attempts,
    });
  }

  private async resetFailedAttempts(userId: string, email: string) {
    await GlobalPrisma.adminProfile.update({
      where: { userId },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  // ==================== EMERGENCY ====================
  private async isAdminSystemDisabled(): Promise<boolean> {
    const state = await GlobalPrisma.adminEmergencyControl.findFirst();
    return state?.globalDisabled ?? false;
  }

  // ==================== IP ALLOWLIST ====================
  async checkIPAllowlist(ip: string): Promise<boolean> {
    const entries = await GlobalPrisma.adminIPAllowlist.findMany();
    if (entries.length === 0) return true;
    return entries.some((e) => e.ipAddress === ip);
  }

  async addIPToAllowlist(ipAddress: string, adminId: string) {
    await GlobalPrisma.adminIPAllowlist.upsert({
      where: { ipAddress },
      update: { addedBy: adminId },
      create: { ipAddress, addedBy: adminId },
    });

    // invalidate cache
    await this.tryRedisDel("admin:ip:allowlist:all");

    AuditLogger.audit("admin.ip_allowlist.added", {
      actor: adminId,
      actorType: "ADMIN",
      metadata: { ipAddress },
    });
  }

  async removeIPFromAllowlist(ipAddress: string, adminId: string) {
    await GlobalPrisma.adminIPAllowlist.delete({
      where: { ipAddress },
    });

    // invalidate cache
    await this.tryRedisDel("admin:ip:allowlist:all");

    AuditLogger.audit("admin.ip_allowlist.removed", {
      actor: adminId,
      actorType: "ADMIN",
      metadata: { ipAddress },
    });
  }

  // ==================== REDIS HELPERS (NON-CRITICAL) ====================
  private async tryRedisSet(
    key: string,
    value: string,
    ttl?: number
  ): Promise<void> {
    try {
      if (this.redis.isConnected()) {
        await this.redis.set(key, value, ttl);
      }
    } catch (err) {
      // redis failure is not critical - so i just log
      SecurityLogger.systemEvent("Redis SET failed (non-critical)", { key });
    }
  }

  private async tryRedisGet(key: string): Promise<string | null> {
    try {
      if (this.redis.isConnected()) {
        return await this.redis.get(key);
      }
    } catch (err) {
      // silently fail and use database fallback
    }
    return null;
  }

  private async tryRedisDel(key: string): Promise<void> {
    try {
      if (this.redis.isConnected()) {
        await this.redis.del(key);
      }
    } catch (err) {
      // not critical
    }
  }

  // ==================== ADMIN ROLE MANAGEMENT ====================
  async getAdminRole(userId: string): Promise<AdminRole> {
    const cacheKey = `admin:role:${userId}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return cached as AdminRole;

    const profile = await GlobalPrisma.adminProfile.findUnique({
      where: { userId },
      select: {
        role: true,
        isActive: true,
      },
    });

    if (!profile || !profile.isActive) {
      throw new Error("Admin access revoked");
    }

    // cache for fast access
    await this.redis.set(cacheKey, profile.role, 300);

    return profile.role;
  }

  async setAdminRole(
    userId: string,
    newRole: AdminRole,
    setBy: string,
    reason?: string
  ) {
    const existing = await GlobalPrisma.adminProfile.findUnique({
      where: { userId },
    });

    const previousRole = existing?.role ?? null;
    await GlobalPrisma.$transaction([
      GlobalPrisma.adminProfile.upsert({
        where: { userId },
        update: { role: newRole, isActive: true },
        create: { userId, role: newRole, isActive: true },
      }),
      ...(previousRole
        ? [
            GlobalPrisma.adminRoleHistory.create({
              data: {
                adminUserId: userId,
                previousRole,
                newRole,
                changedBy: setBy,
                reason,
              },
            }),
          ]
        : []),
    ]);

    await this.redis.del(`admin:role:${userId}`);

    AuditLogger.audit("admin.role.updated", {
      actor: setBy,
      actorType: "ADMIN",
      userId,
      metadata: { oldRole: previousRole, newRole: newRole, reason },
    });
  }

  // ==================== 2FA SETUP ====================
  async setup2FA(userId: string): Promise<{
    secret: string;
    qrCodeUrl: string;
  }> {
    const user = await GlobalPrisma.globalUser.findUnique({
      where: { id: userId },
    });

    if (!user) throw new Error("User not found");

    const secret = speakeasy.generateSecret({
      name: `Ebinum Admin (${user.email})`,
      issuer: "Ebinum",
    });

    // store in database with expiry
    await GlobalPrisma.adminTwoFactorSetup.upsert({
      where: { userId },
      update: {
        secret: secret.base32,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
      create: {
        userId,
        secret: secret.base32,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    // also cache in Redis for performance
    await this.tryRedisSet(`admin:2fa:setup:${userId}`, secret.base32, 600);

    return {
      secret: secret.base32,
      qrCodeUrl: secret.otpauth_url!,
    };
  }

  async confirm2FA(userId: string, code: string): Promise<boolean> {
    // try Redis first
    let secret = await this.tryRedisGet(`admin:2fa:setup:${userId}`);

    if (!secret) {
      // fallback to database
      const setup = await GlobalPrisma.adminTwoFactorSetup.findUnique({
        where: { userId },
      });

      if (!setup || setup.expiresAt < new Date()) {
        throw new Error("2FA setup not initiated or expired");
      }

      secret = setup.secret;
    }

    const verified = speakeasy.totp.verify({
      secret,
      encoding: "base32",
      token: code,
      window: 2,
    });

    if (!verified) return false;

    // save to database
    await GlobalPrisma.globalUser.update({
      where: { id: userId },
      data: {
        twoFactorSecret: secret,
        twoFactorEnabled: true,
      },
    });

    // cleanup
    await this.tryRedisDel(`admin:2fa:setup:${userId}`);
    await GlobalPrisma.adminTwoFactorSetup.deleteMany({
      where: { userId },
    });

    AuditLogger.audit("admin.2fa.enabled", {
      actor: userId,
      actorType: "ADMIN",
      userId,
    });

    return true;
  }

  async disable2FA(userId: string, code: string): Promise<boolean> {
    const user = await GlobalPrisma.globalUser.findUnique({
      where: { id: userId },
    });

    if (!user || !user.twoFactorSecret) {
      throw new Error("2FA not enabled");
    }

    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: "base32",
      token: code,
      window: 2,
    });

    if (!verified) return false;

    await GlobalPrisma.globalUser.update({
      where: { id: userId },
      data: {
        twoFactorSecret: null,
        twoFactorEnabled: false,
      },
    });

    AuditLogger.audit("admin.2fa.disabled", {
      actor: userId,
      actorType: "ADMIN",
      userId,
    });

    return true;
  }
}
