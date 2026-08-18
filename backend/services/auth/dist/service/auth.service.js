"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
// backend/services/auth/src/service/auth.service.ts
const bcrypt_1 = __importDefault(require("bcrypt"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const speakeasy_1 = __importDefault(require("speakeasy"));
const crypto_1 = __importDefault(require("crypto"));
const logger_1 = require("@shared/logger/logger");
const global_prisma_1 = require("@shared/database/global-prisma");
const country_config_1 = require("@shared/domain/country/country.config");
const helper_1 = require("@shared/utils/helper");
const prisma_1 = require("@shared/generated/prisma");
class AuthService {
    constructor(kafka, redisClient, shardRouter) {
        this.kafka = kafka;
        this.redisClient = redisClient;
        this.shardRouter = shardRouter;
    }
    // ==================== REGISTER ====================
    async register(input, correlationId) {
        const { email, password, role, country, businessName, firstName, lastName, } = input;
        try {
            if (!country_config_1.CountryService.isCountryActive(country)) {
                throw new Error(`${country} is not yet supported`);
            }
            const userId = crypto_1.default.randomUUID();
            const passwordHash = await bcrypt_1.default.hash(password, 12);
            const defaultCurrency = country_config_1.CountryService.getCurrencyForCountry(country);
            // validate merchant requirements
            if (role === "MERCHANT" && !businessName) {
                throw new Error("Business name required for merchants");
            }
            // create global user
            const globalUser = await global_prisma_1.GlobalPrisma.$transaction(async (tx) => {
                const existing = await tx.globalUser.findUnique({
                    where: { email },
                });
                if (existing)
                    throw new Error("Email already registered");
                return await tx.globalUser.create({
                    data: {
                        id: userId,
                        email,
                        passwordHash,
                        role,
                        country,
                        defaultCurrency,
                        shardKey: userId,
                    },
                });
            });
            // create sharded user
            try {
                await this.shardRouter.executeScoped(userId, async (db) => {
                    return db.user.create({
                        data: {
                            id: userId,
                            role,
                            ...(role === "MERCHANT" && {
                                merchant: {
                                    create: {
                                        businessName: businessName,
                                        businessCountry: country,
                                        testBalance: 0,
                                        liveBalance: 0,
                                        testCurrency: defaultCurrency,
                                        liveCurrency: defaultCurrency,
                                        kycStatus: "NOT_STARTED",
                                    },
                                },
                            }),
                            ...(role === "CUSTOMER" && {
                                customer: {
                                    create: {
                                        firstName,
                                        lastName,
                                    },
                                },
                            }),
                        },
                    });
                });
            }
            catch (shardError) {
                // rollback global user if shard creation fails
                await global_prisma_1.GlobalPrisma.globalUser.delete({
                    where: { id: userId },
                });
                throw shardError;
            }
            logger_1.AuditLogger.audit("user.registered", {
                actor: email,
                actorType: "USER",
                userId,
                email,
                role,
                country,
                currency: defaultCurrency,
                environment: prisma_1.Environment.TEST, // registration is always in test initially
                correlationId,
            });
            this.kafka
                .publishUserSignUp({
                userId,
                email,
            })
                .catch((err) => logger_1.Logger.warn("Failed to publish user.login event", {
                userId,
                error: err.message,
            }));
            return { userId, email, role, country, currency: defaultCurrency };
        }
        catch (error) {
            logger_1.Logger.error("Registration failed", {
                email,
                error: error.message,
                correlationId,
            });
            throw error;
        }
    }
    // ==================== LOGIN ====================
    async login(input, correlationId, ipAddress, userAgent) {
        const { email, password, twoFactorCode, deviceFingerprint } = input;
        try {
            // authenticate via global user
            const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
                where: { email },
            });
            if (!globalUser) {
                logger_1.SecurityLogger.loginAttempt(email, false, ipAddress);
                throw new Error("Invalid credentials");
            }
            if (!globalUser.isActive) {
                logger_1.SecurityLogger.loginAttempt(email, false, ipAddress);
                throw new Error("This account is deactivated. Contact support");
            }
            // verify password
            const isValidPassword = await bcrypt_1.default.compare(password, globalUser.passwordHash);
            if (!isValidPassword) {
                logger_1.SecurityLogger.loginAttempt(email, false, ipAddress);
                throw new Error("Invalid credentials");
            }
            // check 2FA if enabled
            if (globalUser.twoFactorEnabled) {
                if (!twoFactorCode) {
                    return {
                        requires2FA: true,
                        userId: globalUser.id,
                    };
                }
                const isValid = speakeasy_1.default.totp.verify({
                    secret: globalUser.twoFactorSecret,
                    encoding: "base32",
                    token: twoFactorCode,
                    window: 2,
                });
                if (!isValid) {
                    logger_1.SecurityLogger.loginAttempt(email, false, ipAddress);
                    throw new Error("Invalid 2FA code");
                }
            }
            // fetch profile from sharded User
            const user = await this.shardRouter.executeScoped(globalUser.id, async (db) => {
                return db.user.findUnique({
                    where: { id: globalUser.id },
                    include: {
                        merchant: true,
                        customer: true,
                    },
                });
            });
            if (!user) {
                throw new Error("User profile not found");
            }
            const { deviceName } = (0, helper_1.extractDeviceName)(userAgent);
            // device management
            let device;
            if (deviceFingerprint) {
                device = await this.shardRouter.executeScoped(user.id, async (db) => {
                    const existingDevice = await db.device.findFirst({
                        where: {
                            userId: user.id,
                            fingerprint: deviceFingerprint,
                        },
                    });
                    if (existingDevice) {
                        await db.device.update({
                            where: { id: existingDevice.id },
                            data: { lastUsedAt: new Date() },
                        });
                        return existingDevice;
                    }
                    else {
                        return await db.device.create({
                            data: {
                                userId: user.id,
                                deviceName,
                                deviceType: (0, helper_1.inferDeviceType)(userAgent),
                                fingerprint: deviceFingerprint,
                                lastUsedAt: new Date(),
                            },
                        });
                    }
                });
            }
            // generate tokens
            const accessToken = this.generateAccessToken({
                userId: user.id,
                email: globalUser.email,
                role: user.role,
            });
            const refreshToken = crypto_1.default.randomBytes(40).toString("hex");
            const refreshTokenExpiry = new Date();
            refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + AuthService.REFRESH_TOKEN_EXPIRY_DAYS);
            // store session (Redis + Sharded DB)
            await Promise.all([
                this.redisClient.setSession(user.id, refreshToken, {
                    userId: user.id,
                    email: globalUser.email,
                    role: user.role,
                    deviceId: device?.id,
                    ipAddress,
                    userAgent,
                }, AuthService.REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60),
                this.shardRouter.executeScoped(user.id, async (db) => {
                    return db.session.create({
                        data: {
                            userId: user.id,
                            refreshToken,
                            expiresAt: refreshTokenExpiry,
                            ipAddress,
                            userAgent,
                            deviceId: device?.id,
                        },
                    });
                }),
            ]);
            // update last login (sharded)
            await this.shardRouter.executeScoped(user.id, async (db) => {
                return db.user.update({
                    where: { id: user.id },
                    data: { lastLoginAt: new Date() },
                });
            });
            logger_1.AuditLogger.audit("user.login", {
                actor: globalUser.email,
                actorType: "USER",
                userId: user.id,
                email: globalUser.email,
                ipAddress,
                deviceId: device?.id,
                correlationId,
            });
            this.kafka
                .publishUserLogin({
                userId: user.id,
                email: globalUser.email,
                timestamp: new Date().toISOString(),
                ipAddress,
                device: deviceName || "Unknown device",
            })
                .catch((err) => logger_1.Logger.warn("Failed to publish user.login event", {
                userId: user.id,
                error: err.message,
            }));
            return {
                accessToken,
                refreshToken,
                user: {
                    id: user.id,
                    email: globalUser.email,
                    role: user.role,
                    merchant: user.merchant,
                    customer: user.customer,
                },
            };
        }
        catch (error) {
            logger_1.Logger.error("Login failed", {
                email,
                ipAddress,
                error: error.message,
                correlationId,
            });
            throw error;
        }
    }
    // ==================== REFRESH TOKEN ====================
    async refreshToken(refreshToken, correlationId) {
        try {
            // trying Redis first
            const cachedSession = await this.redisClient.getSession("*", refreshToken);
            if (cachedSession) {
                const newAccessToken = this.generateAccessToken({
                    userId: cachedSession.userId,
                    email: cachedSession.email,
                    role: cachedSession.role,
                });
                logger_1.AuditLogger.audit("token.refreshed", {
                    actor: cachedSession.email,
                    actorType: "USER",
                    userId: cachedSession.userId,
                    correlationId,
                });
                return {
                    accessToken: newAccessToken,
                    refreshToken,
                };
            }
            // fallback: Scan shards for session
            const result = await this.shardRouter.executeGlobal(async (db) => {
                const session = await db.session.findUnique({
                    where: { refreshToken },
                });
                if (!session)
                    return null;
                // add 30s clock buffer to avoid drift
                if (session.expiresAt.getTime() + 30000 < Date.now())
                    return null;
                return { session, db };
            });
            if (!result)
                throw new Error("Invalid or expired refresh token");
            const { session, db } = result;
            const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
                where: { id: session.userId },
                select: { email: true, role: true },
            });
            if (!globalUser)
                throw new Error("User not found");
            // rotate tokens
            const newRefreshToken = crypto_1.default.randomBytes(40).toString("hex");
            const newExpiry = new Date();
            newExpiry.setDate(newExpiry.getDate() + AuthService.REFRESH_TOKEN_EXPIRY_DAYS);
            await Promise.all([
                this.redisClient.setSession(session.userId, newRefreshToken, {
                    userId: session.userId,
                    email: globalUser.email,
                    role: globalUser.role,
                }, AuthService.REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60),
                db.session.update({
                    where: { id: session.id },
                    data: {
                        refreshToken: newRefreshToken,
                        expiresAt: newExpiry,
                    },
                }),
            ]);
            return {
                accessToken: this.generateAccessToken({
                    userId: session.userId,
                    email: globalUser.email,
                    role: globalUser.role,
                }),
                refreshToken: newRefreshToken,
            };
        }
        catch (error) {
            logger_1.Logger.error("Token refresh failed", {
                error: error.message,
                correlationId,
            });
            throw error;
        }
    }
    // ==================== PASSWORD RESET ====================
    async requestPasswordReset(email, correlationId) {
        try {
            const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
                where: { email },
            });
            if (!globalUser) {
                // does not reveal if email does not exist
                return { success: true };
            }
            const token = crypto_1.default.randomBytes(32).toString("hex");
            const hashedToken = crypto_1.default
                .createHash("sha256")
                .update(token)
                .digest("hex");
            const expiresAt = new Date(Date.now() + AuthService.RESET_TOKEN_EXPIRY * 1000);
            // store reset token in sharded DB
            await this.shardRouter.executeScoped(globalUser.id, async (db) => {
                return db.passwordReset.create({
                    data: {
                        userId: globalUser.id,
                        token: hashedToken,
                        expiresAt,
                    },
                });
            });
            logger_1.AuditLogger.audit("password.reset_requested", {
                actor: email,
                actorType: "USER",
                userId: globalUser.id,
                email,
                correlationId,
            });
            this.kafka
                .publishPasswordResetRequested({
                userId: globalUser.id,
                email,
                resetToken: token,
                expiresInMinutes: 60,
            })
                .catch((err) => logger_1.Logger.warn("Failed to publish password.reset.requested event", {
                userId: globalUser.id,
                error: err.message,
            }));
            return { success: true, token };
        }
        catch (error) {
            logger_1.Logger.error("Password reset request failed", {
                email,
                error: error.message,
                correlationId,
            });
            throw error;
        }
    }
    async resetPassword(token, newPassword, correlationId) {
        try {
            const hashedToken = crypto_1.default
                .createHash("sha256")
                .update(token)
                .digest("hex");
            // find reset record in shards
            const result = await this.shardRouter.executeGlobal(async (db) => {
                const resetRecord = await db.passwordReset.findFirst({
                    where: {
                        token: hashedToken,
                        used: false,
                        expiresAt: { gte: new Date() },
                    },
                });
                if (!resetRecord)
                    return null;
                return { resetRecord, db };
            });
            if (!result)
                throw new Error("Invalid or expired reset token");
            const { resetRecord, db } = result;
            const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
                where: {
                    id: resetRecord.userId,
                },
            });
            if (!globalUser)
                throw new Error("User not found");
            const passwordHash = await bcrypt_1.default.hash(newPassword, 12);
            // update password in GlobalUser
            await global_prisma_1.GlobalPrisma.globalUser.update({
                where: { id: resetRecord.userId },
                data: { passwordHash },
            });
            // mark reset token as used and delete sessions
            await db.$transaction(async (tx) => {
                await tx.passwordReset.update({
                    where: { id: resetRecord.id },
                    data: { used: true },
                });
                await tx.session.deleteMany({
                    where: { userId: resetRecord.userId },
                });
            });
            // clear Redis sessions
            await this.redisClient.deleteAllSessions(resetRecord.userId);
            logger_1.AuditLogger.audit("password.reset", {
                actor: "system",
                actorType: "SYSTEM",
                userId: resetRecord.userId,
                correlationId,
            });
            this.kafka
                .publishPasswordChanged({
                userId: resetRecord.userId,
                email: globalUser.email,
                timestamp: new Date().toISOString(),
            })
                .catch((err) => logger_1.Logger.warn("Failed to publish password.changed event", {
                userId: resetRecord.userId,
                error: err.message,
            }));
            return { success: true };
        }
        catch (error) {
            logger_1.Logger.error("Password reset failed", {
                error: error.message,
                correlationId,
            });
            throw error;
        }
    }
    // ==================== 2FA METHODS ====================
    async setup2FA(userId, correlationId) {
        try {
            const secret = speakeasy_1.default.generateSecret({
                name: "Payment System",
                length: 32,
            });
            // store secret in GlobalUser
            await global_prisma_1.GlobalPrisma.globalUser.update({
                where: { id: userId },
                data: { twoFactorSecret: secret.base32 },
            });
            return {
                secret: secret.base32,
                qrCode: secret.otpauth_url,
            };
        }
        catch (error) {
            logger_1.Logger.error("2FA setup failed", {
                userId,
                error: error.message,
                correlationId,
            });
            throw error;
        }
    }
    async enable2FA(userId, token, correlationId) {
        try {
            const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
                where: { id: userId },
            });
            if (!globalUser?.twoFactorSecret) {
                throw new Error("2FA not set up");
            }
            const isValid = speakeasy_1.default.totp.verify({
                secret: globalUser.twoFactorSecret,
                encoding: "base32",
                token,
                window: 2,
            });
            if (!isValid) {
                throw new Error("Invalid verification code");
            }
            await global_prisma_1.GlobalPrisma.globalUser.update({
                where: { id: userId },
                data: { twoFactorEnabled: true },
            });
            logger_1.SecurityLogger.twoFactorEnabled(userId);
            logger_1.AuditLogger.audit("2fa.enabled", {
                actor: globalUser.email,
                actorType: "USER",
                userId,
                correlationId,
            });
            this.kafka
                .publishTwoFactorToggled({
                userId,
                email: globalUser.email,
                enabled: true,
                timestamp: new Date().toISOString(),
            })
                .catch((err) => logger_1.Logger.warn("Failed to publish 2fa.toggled event", {
                userId,
                error: err.message,
            }));
            return { success: true };
        }
        catch (error) {
            logger_1.Logger.error("2FA enable failed", {
                userId,
                error: error.message,
                correlationId,
            });
            throw error;
        }
    }
    async disable2FA(userId, token, correlationId) {
        try {
            const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
                where: { id: userId },
            });
            if (!globalUser?.twoFactorEnabled) {
                throw new Error("2FA not enabled");
            }
            const isValid = speakeasy_1.default.totp.verify({
                secret: globalUser.twoFactorSecret,
                encoding: "base32",
                token,
                window: 2,
            });
            if (!isValid)
                throw new Error("Invalid verification code");
            await global_prisma_1.GlobalPrisma.globalUser.update({
                where: { id: userId },
                data: {
                    twoFactorEnabled: false,
                    twoFactorSecret: null,
                },
            });
            logger_1.SecurityLogger.twoFactorDisabled(userId);
            logger_1.AuditLogger.audit("2fa.disabled", {
                actor: globalUser.email,
                actorType: "USER",
                userId,
                correlationId,
            });
            this.kafka
                .publishTwoFactorToggled({
                userId,
                email: globalUser.email,
                enabled: false,
                timestamp: new Date().toISOString(),
            })
                .catch((err) => logger_1.Logger.warn("Failed to publish 2fa.toggled event", {
                userId,
                error: err.message,
            }));
            return { success: true };
        }
        catch (error) {
            logger_1.Logger.error("2FA disable failed", {
                userId,
                error: error.message,
                correlationId,
            });
            throw error;
        }
    }
    // ==================== LOGOUT ====================
    async logout(refreshToken, correlationId) {
        try {
            const result = await this.shardRouter.executeGlobal(async (db) => {
                const session = await db.session.findUnique({
                    where: { refreshToken },
                });
                if (!session)
                    return null;
                return { session, db };
            });
            if (!result)
                return;
            const { session, db } = result;
            await Promise.all([
                this.redisClient.deleteSession(session.userId, refreshToken),
                db.session.delete({ where: { id: session.id } }),
            ]);
            logger_1.AuditLogger.audit("user.logout", {
                actor: "user",
                actorType: "USER",
                userId: session.userId,
                correlationId,
            });
        }
        catch (error) {
            logger_1.Logger.error("Logout failed", {
                error: error.message,
                correlationId,
            });
        }
    }
    async logoutAllDevices(userId) {
        try {
            await this.shardRouter.executeScoped(userId, async (db) => {
                return db.session.deleteMany({
                    where: { userId },
                });
            });
            await this.redisClient.deleteAllSessions(userId);
            logger_1.AuditLogger.audit("user.logout_all", {
                actor: "user",
                actorType: "USER",
                userId,
            });
        }
        catch (error) {
            logger_1.Logger.error("Logout all devices failed", {
                userId,
                error: error.message,
            });
            throw error;
        }
    }
    // ==================== DEVICE MANAGEMENT ====================
    async getUserDevices(userId) {
        try {
            return await this.shardRouter.executeScoped(userId, async (db) => {
                return db.device.findMany({
                    where: { userId },
                    orderBy: { lastUsedAt: "desc" },
                });
            });
        }
        catch (error) {
            logger_1.Logger.error("Get devices failed", {
                userId,
                error: error.message,
            });
            throw error;
        }
    }
    async trustDevice(userId, deviceId) {
        try {
            await this.shardRouter.executeScoped(userId, async (db) => {
                return db.device.update({
                    where: {
                        id: deviceId,
                        userId,
                    },
                    data: { isTrusted: true },
                });
            });
            logger_1.AuditLogger.audit("device.trusted", {
                actor: "user",
                actorType: "USER",
                userId,
                deviceId,
            });
            return { success: true };
        }
        catch (error) {
            logger_1.Logger.error("Trust device failed", {
                userId,
                deviceId,
                error: error.message,
            });
            throw error;
        }
    }
    async removeDevice(userId, deviceId) {
        try {
            await this.shardRouter.executeScoped(userId, async (db) => {
                await db.session.deleteMany({
                    where: { userId, deviceId },
                });
                await db.device.delete({
                    where: { id: deviceId, userId },
                });
            });
            logger_1.AuditLogger.audit("device.removed", {
                actor: "user",
                actorType: "USER",
                userId,
                deviceId,
            });
            return { success: true };
        }
        catch (error) {
            logger_1.Logger.error("Remove device failed", {
                userId,
                deviceId,
                error: error.message,
            });
            throw error;
        }
    }
    // ==================== UTILITIES ====================
    static verifyAccessToken(token) {
        try {
            return jsonwebtoken_1.default.verify(token, AuthService.JWT_SECRET);
        }
        catch (error) {
            throw new Error("Invalid or expired token");
        }
    }
    generateAccessToken(payload) {
        return jsonwebtoken_1.default.sign(payload, AuthService.JWT_SECRET, {
            expiresIn: AuthService.ACCESS_TOKEN_EXPIRY,
        });
    }
}
exports.AuthService = AuthService;
AuthService.ACCESS_TOKEN_EXPIRY = "15m";
AuthService.REFRESH_TOKEN_EXPIRY_DAYS = 7;
AuthService.RESET_TOKEN_EXPIRY = 60 * 60; // 1 hour
AuthService.JWT_SECRET = process.env.JWT_SECRET;
