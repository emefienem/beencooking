import { RedisClient } from "@shared/database/redis";
import { AdminRole } from "@shared/generated/prisma";
import { AdminPermissions, AdminSession } from "../types/admin.types";
export declare class AdminAuthService {
    private redis;
    private readonly SESSION_EXPIRY;
    private readonly MAX_LOGIN_ATTEMPTS;
    private readonly LOCKOUT_DURATION;
    constructor(redis: RedisClient);
    private hashToken;
    private generateToken;
    getPermissions(role: AdminRole): AdminPermissions;
    login(email: string, password: string, ipAddress: string): Promise<{
        requiresTwoFactor: boolean;
        sessionToken?: string;
        tempToken?: string;
    }>;
    verifyTwoFactor(tempToken: string, code: string): Promise<string>;
    private createSession;
    verifySession(token: string): Promise<AdminSession | null>;
    logout(token: string): Promise<void>;
    private isLoginLocked;
    private handleFailedLogin;
    private resetFailedAttempts;
    private isAdminSystemDisabled;
    checkIPAllowlist(ip: string): Promise<boolean>;
    addIPToAllowlist(ipAddress: string, adminId: string): Promise<void>;
    removeIPFromAllowlist(ipAddress: string, adminId: string): Promise<void>;
    private tryRedisSet;
    private tryRedisGet;
    private tryRedisDel;
    getAdminRole(userId: string): Promise<AdminRole>;
    setAdminRole(userId: string, newRole: AdminRole, setBy: string, reason?: string): Promise<void>;
    setup2FA(userId: string): Promise<{
        secret: string;
        qrCodeUrl: string;
    }>;
    confirm2FA(userId: string, code: string): Promise<boolean>;
    disable2FA(userId: string, code: string): Promise<boolean>;
}
