"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminAuthService = void 0;
// backend/services/admin/src/service/admin.auth.service.ts
const crypto_1 = __importDefault(require("crypto"));
const bcrypt_1 = __importDefault(require("bcrypt"));
const speakeasy_1 = __importDefault(require("speakeasy"));
const global_prisma_1 = require("@shared/database/global-prisma");
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
class AdminAuthService {
    constructor(redis) {
        this.redis = redis;
        this.SESSION_EXPIRY = 60 * 60 * 8; // 8 hours
        this.MAX_LOGIN_ATTEMPTS = 5;
        this.LOCKOUT_DURATION = 30 * 60; // 30 minutes
    }
    // ==================== TOKEN HELPERS ====================
    hashToken(token) {
        return crypto_1.default.createHash("sha256").update(token).digest("hex");
    }
    generateToken(bytes = 32) {
        return crypto_1.default.randomBytes(bytes).toString("hex");
    }
    // ==================== PERMISSIONS ====================
    getPermissions(role) {
        switch (role) {
            case prisma_1.AdminRole.SUPER_ADMIN:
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
            case prisma_1.AdminRole.RISK_OPS:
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
            case prisma_1.AdminRole.SUPPORT:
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
    async login(email, password, ipAddress) {
        if (await this.isLoginLocked(email)) {
            throw new Error("Account temporarily locked");
        }
        const user = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: { email },
            include: { adminProfile: true },
        });
        if (!user || user.role !== prisma_1.UserRole.ADMIN) {
            await this.handleFailedLogin(email, ipAddress);
            throw new Error("Invalid credentials");
        }
        if (!user.isActive || !user.adminProfile?.isActive) {
            throw new Error("Admin account inactive");
        }
        if (!(await this.checkIPAllowlist(ipAddress))) {
            logger_1.SecurityLogger.suspiciousActivity("Admin IP blocked", {
                email,
                ipAddress,
            });
            throw new Error("Access denied");
        }
        const passwordValid = await bcrypt_1.default.compare(password, user.passwordHash);
        if (!passwordValid) {
            await this.handleFailedLogin(email, ipAddress);
            throw new Error("Invalid credentials");
        }
        await this.resetFailedAttempts(user.id, email);
        if (user.twoFactorEnabled) {
            const tempToken = this.generateToken();
            const tokenHash = this.hashToken(tempToken);
            await global_prisma_1.GlobalPrisma.adminTwoFactorTemp.create({
                data: {
                    token: tokenHash,
                    userId: user.id,
                    ipAddress,
                    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
                },
            });
            return { requiresTwoFactor: true, tempToken };
        }
        const sessionToken = await this.createSession(user.id, email, user.adminProfile.role, ipAddress, true);
        logger_1.AuditLogger.audit("admin.login.success", {
            actor: email,
            actorType: "ADMIN",
            userId: user.id,
        });
        return { requiresTwoFactor: false, sessionToken };
    }
    // ==================== 2FA ====================
    async verifyTwoFactor(tempToken, code) {
        const tokenHash = this.hashToken(tempToken);
        const temp = await global_prisma_1.GlobalPrisma.adminTwoFactorTemp.findUnique({
            where: { token: tokenHash },
            include: { user: true },
        });
        if (!temp || temp.expiresAt < new Date()) {
            throw new Error("Invalid or expired 2FA token");
        }
        await global_prisma_1.GlobalPrisma.adminTwoFactorTemp.delete({
            where: { token: tokenHash },
        });
        let userId = temp.userId;
        let email = temp.user.email;
        let ipAddress = temp.ipAddress;
        const user = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: { id: userId },
            include: { adminProfile: true },
        });
        if (!user || !user.twoFactorSecret) {
            throw new Error("Two-factor authentication not configured");
        }
        const verified = speakeasy_1.default.totp.verify({
            secret: temp.user.twoFactorSecret,
            encoding: "base32",
            token: code,
            window: 2,
        });
        if (!verified) {
            logger_1.SecurityLogger.suspiciousActivity("Invalid 2FA code attempt", {
                email,
                ipAddress,
            });
            throw new Error("Invalid 2FA code");
        }
        return this.createSession(userId, email, user.adminProfile.role, temp.ipAddress, true);
    }
    // ==================== SESSION ====================
    async createSession(userId, email, role, ipAddress, twoFactorVerified) {
        const rawToken = this.generateToken();
        const tokenHash = this.hashToken(rawToken);
        const expiresAt = new Date(Date.now() + this.SESSION_EXPIRY * 1000);
        await global_prisma_1.GlobalPrisma.adminSession.create({
            data: {
                sessionToken: tokenHash,
                userId,
                expiresAt,
                ipAddress,
                twoFactorVerified,
            },
        });
        const session = {
            adminId: userId,
            email,
            role,
            sessionToken: rawToken,
            expiresAt,
            ipAddress,
            twoFactorVerified,
        };
        await this.redis.set(`admin:session:${tokenHash}`, JSON.stringify(session), this.SESSION_EXPIRY);
        return rawToken;
    }
    async verifySession(token) {
        if (await this.isAdminSystemDisabled())
            return null;
        const tokenHash = this.hashToken(token);
        const cached = await this.redis.get(`admin:session:${tokenHash}`);
        if (cached)
            return JSON.parse(cached);
        const dbSession = await global_prisma_1.GlobalPrisma.adminSession.findUnique({
            where: { sessionToken: tokenHash },
            include: {
                user: { include: { adminProfile: true } },
            },
        });
        if (!dbSession || dbSession.expiresAt < new Date()) {
            return null;
        }
        const session = {
            adminId: dbSession.userId,
            email: dbSession.user.email,
            role: dbSession.user.adminProfile.role,
            sessionToken: token,
            expiresAt: dbSession.expiresAt,
            ipAddress: dbSession.ipAddress,
            twoFactorVerified: dbSession.twoFactorVerified,
        };
        await this.redis.set(`admin:session:${tokenHash}`, JSON.stringify(session), this.SESSION_EXPIRY);
        return session;
    }
    async logout(token) {
        const tokenHash = this.hashToken(token);
        await global_prisma_1.GlobalPrisma.adminSession.deleteMany({
            where: { sessionToken: tokenHash },
        });
        await this.redis.del(`admin:session:${tokenHash}`);
    }
    // ==================== LOCKOUT ====================
    async isLoginLocked(email) {
        const user = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: { email },
            select: {
                adminProfile: { select: { lockedUntil: true } },
            },
        });
        return (!!user?.adminProfile?.lockedUntil &&
            user.adminProfile.lockedUntil > new Date());
    }
    async handleFailedLogin(email, ipAddress) {
        const user = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: { email },
            include: { adminProfile: true },
        });
        if (!user?.adminProfile)
            return;
        const attempts = user.adminProfile.failedLoginAttempts + 1;
        const update = { failedLoginAttempts: attempts };
        if (attempts >= this.MAX_LOGIN_ATTEMPTS) {
            update.lockedUntil = new Date(Date.now() + this.LOCKOUT_DURATION * 1000);
        }
        await global_prisma_1.GlobalPrisma.adminProfile.update({
            where: { userId: user.id },
            data: update,
        });
        logger_1.SecurityLogger.suspiciousActivity("Admin login failed", {
            email,
            ipAddress,
            attempts,
        });
    }
    async resetFailedAttempts(userId, email) {
        await global_prisma_1.GlobalPrisma.adminProfile.update({
            where: { userId },
            data: { failedLoginAttempts: 0, lockedUntil: null },
        });
    }
    // ==================== EMERGENCY ====================
    async isAdminSystemDisabled() {
        const state = await global_prisma_1.GlobalPrisma.adminEmergencyControl.findFirst();
        return state?.globalDisabled ?? false;
    }
    // ==================== IP ALLOWLIST ====================
    async checkIPAllowlist(ip) {
        const entries = await global_prisma_1.GlobalPrisma.adminIPAllowlist.findMany();
        if (entries.length === 0)
            return true;
        return entries.some((e) => e.ipAddress === ip);
    }
    async addIPToAllowlist(ipAddress, adminId) {
        await global_prisma_1.GlobalPrisma.adminIPAllowlist.upsert({
            where: { ipAddress },
            update: { addedBy: adminId },
            create: { ipAddress, addedBy: adminId },
        });
        // invalidate cache
        await this.tryRedisDel("admin:ip:allowlist:all");
        logger_1.AuditLogger.audit("admin.ip_allowlist.added", {
            actor: adminId,
            actorType: "ADMIN",
            metadata: { ipAddress },
        });
    }
    async removeIPFromAllowlist(ipAddress, adminId) {
        await global_prisma_1.GlobalPrisma.adminIPAllowlist.delete({
            where: { ipAddress },
        });
        // invalidate cache
        await this.tryRedisDel("admin:ip:allowlist:all");
        logger_1.AuditLogger.audit("admin.ip_allowlist.removed", {
            actor: adminId,
            actorType: "ADMIN",
            metadata: { ipAddress },
        });
    }
    // ==================== REDIS HELPERS (NON-CRITICAL) ====================
    async tryRedisSet(key, value, ttl) {
        try {
            if (this.redis.isConnected()) {
                await this.redis.set(key, value, ttl);
            }
        }
        catch (err) {
            // redis failure is not critical - so i just log
            logger_1.SecurityLogger.systemEvent("Redis SET failed (non-critical)", { key });
        }
    }
    async tryRedisGet(key) {
        try {
            if (this.redis.isConnected()) {
                return await this.redis.get(key);
            }
        }
        catch (err) {
            // silently fail and use database fallback
        }
        return null;
    }
    async tryRedisDel(key) {
        try {
            if (this.redis.isConnected()) {
                await this.redis.del(key);
            }
        }
        catch (err) {
            // not critical
        }
    }
    // ==================== ADMIN ROLE MANAGEMENT ====================
    async getAdminRole(userId) {
        const cacheKey = `admin:role:${userId}`;
        const cached = await this.redis.get(cacheKey);
        if (cached)
            return cached;
        const profile = await global_prisma_1.GlobalPrisma.adminProfile.findUnique({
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
    async setAdminRole(userId, newRole, setBy, reason) {
        const existing = await global_prisma_1.GlobalPrisma.adminProfile.findUnique({
            where: { userId },
        });
        const previousRole = existing?.role ?? null;
        await global_prisma_1.GlobalPrisma.$transaction([
            global_prisma_1.GlobalPrisma.adminProfile.upsert({
                where: { userId },
                update: { role: newRole, isActive: true },
                create: { userId, role: newRole, isActive: true },
            }),
            ...(previousRole
                ? [
                    global_prisma_1.GlobalPrisma.adminRoleHistory.create({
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
        logger_1.AuditLogger.audit("admin.role.updated", {
            actor: setBy,
            actorType: "ADMIN",
            userId,
            metadata: { oldRole: previousRole, newRole: newRole, reason },
        });
    }
    // ==================== 2FA SETUP ====================
    async setup2FA(userId) {
        const user = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: { id: userId },
        });
        if (!user)
            throw new Error("User not found");
        const secret = speakeasy_1.default.generateSecret({
            name: `Ebinum Admin (${user.email})`,
            issuer: "Ebinum",
        });
        // store in database with expiry
        await global_prisma_1.GlobalPrisma.adminTwoFactorSetup.upsert({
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
            qrCodeUrl: secret.otpauth_url,
        };
    }
    async confirm2FA(userId, code) {
        // try Redis first
        let secret = await this.tryRedisGet(`admin:2fa:setup:${userId}`);
        if (!secret) {
            // fallback to database
            const setup = await global_prisma_1.GlobalPrisma.adminTwoFactorSetup.findUnique({
                where: { userId },
            });
            if (!setup || setup.expiresAt < new Date()) {
                throw new Error("2FA setup not initiated or expired");
            }
            secret = setup.secret;
        }
        const verified = speakeasy_1.default.totp.verify({
            secret,
            encoding: "base32",
            token: code,
            window: 2,
        });
        if (!verified)
            return false;
        // save to database
        await global_prisma_1.GlobalPrisma.globalUser.update({
            where: { id: userId },
            data: {
                twoFactorSecret: secret,
                twoFactorEnabled: true,
            },
        });
        // cleanup
        await this.tryRedisDel(`admin:2fa:setup:${userId}`);
        await global_prisma_1.GlobalPrisma.adminTwoFactorSetup.deleteMany({
            where: { userId },
        });
        logger_1.AuditLogger.audit("admin.2fa.enabled", {
            actor: userId,
            actorType: "ADMIN",
            userId,
        });
        return true;
    }
    async disable2FA(userId, code) {
        const user = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: { id: userId },
        });
        if (!user || !user.twoFactorSecret) {
            throw new Error("2FA not enabled");
        }
        const verified = speakeasy_1.default.totp.verify({
            secret: user.twoFactorSecret,
            encoding: "base32",
            token: code,
            window: 2,
        });
        if (!verified)
            return false;
        await global_prisma_1.GlobalPrisma.globalUser.update({
            where: { id: userId },
            data: {
                twoFactorSecret: null,
                twoFactorEnabled: false,
            },
        });
        logger_1.AuditLogger.audit("admin.2fa.disabled", {
            actor: userId,
            actorType: "ADMIN",
            userId,
        });
        return true;
    }
}
exports.AdminAuthService = AdminAuthService;
