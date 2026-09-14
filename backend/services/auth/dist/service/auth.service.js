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
    async enterDemo(correlationId, ipAddress, userAgent) {
        const userId = crypto_1.default.randomUUID();
        try {
            const country = "ES";
            const defaultCurrency = "EUR";
            // Internal-only email.
            // The visitor never needs to know this.
            const email = `demo-${userId}@demo.ebinum.local`;
            // Random password because the visitor will never
            // authenticate through normal login.
            const passwordHash = await bcrypt_1.default.hash(crypto_1.default.randomBytes(32).toString("hex"), 12);
            // Demo lives for 2 hours.
            const demoExpiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
            await global_prisma_1.GlobalPrisma.globalUser.create({
                data: {
                    id: userId,
                    email,
                    passwordHash,
                    role: "MERCHANT",
                    country,
                    defaultCurrency,
                    shardKey: userId,
                    isActive: true,
                    emailVerified: true,
                    isDemo: true,
                    demoExpiresAt,
                },
            });
            try {
                await this.shardRouter.executeScoped(userId, async (db) => {
                    return db.user.create({
                        data: {
                            id: userId,
                            role: "MERCHANT",
                            merchant: {
                                create: {
                                    businessName: "EBINUM Demo Merchant",
                                    businessCountry: country,
                                    testBalance: 632.49,
                                    heldBalance: 78.0,
                                    liveBalance: 0,
                                    testCurrency: defaultCurrency,
                                    liveCurrency: defaultCurrency,
                                    kycStatus: "APPROVED",
                                    isVerified: true,
                                    tier: "VERIFIED",
                                    isDemo: true,
                                    limitedLive: false,
                                    providerRoutingMode: "AUTOMATIC",
                                    enabledProviders: ["STRIPE", "ADYEN"],
                                },
                            },
                        },
                    });
                });
            }
            catch (shardError) {
                await global_prisma_1.GlobalPrisma.globalUser.delete({
                    where: { id: userId },
                });
                throw shardError;
            }
            await this.seedDemoMerchant(userId);
            const refreshToken = crypto_1.default.randomBytes(40).toString("hex");
            const refreshTokenExpiry = new Date(demoExpiresAt);
            await Promise.all([
                this.redisClient.setSession(userId, refreshToken, {
                    userId,
                    email,
                    role: "MERCHANT",
                    ipAddress,
                    userAgent,
                    isDemo: true,
                    demoExpiresAt: demoExpiresAt.toISOString(),
                }, 2 * 60 * 60),
                this.shardRouter.executeScoped(userId, async (db) => {
                    return db.session.create({
                        data: {
                            userId,
                            refreshToken,
                            expiresAt: refreshTokenExpiry,
                            ipAddress,
                            userAgent,
                        },
                    });
                }),
            ]);
            const accessToken = this.generateAccessToken({
                userId,
                email,
                role: "MERCHANT",
                isDemo: true,
                demoExpiresAt: demoExpiresAt.toISOString(),
            });
            logger_1.AuditLogger.audit("demo.entered", {
                actor: "anonymous",
                actorType: "SYSTEM",
                userId,
                email,
                environment: prisma_1.Environment.TEST,
                correlationId,
            });
            return {
                accessToken,
                refreshToken,
                user: {
                    userId,
                    email,
                    role: "MERCHANT",
                    isDemo: true,
                },
                redirectUrl: "/dashboard",
                isDemo: true,
                environment: prisma_1.Environment.TEST,
                demoExpiresAt: demoExpiresAt.toISOString(),
            };
        }
        catch (error) {
            logger_1.Logger.error("Demo entry failed", {
                error: error.message,
                correlationId,
            });
            throw error;
        }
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
            let isNewDevice = false;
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
                    isNewDevice = true;
                    return db.device.create({
                        data: {
                            userId: user.id,
                            deviceName,
                            deviceType: (0, helper_1.inferDeviceType)(userAgent),
                            fingerprint: deviceFingerprint,
                            lastUsedAt: new Date(),
                        },
                    });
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
            if (isNewDevice) {
                this.kafka
                    .publishSuspiciousLogin({
                    userId: user.id,
                    email: globalUser.email,
                    timestamp: new Date().toISOString(),
                    ipAddress,
                    device: deviceName || "Unknown device",
                    reason: "NEW_DEVICE",
                })
                    .catch((err) => logger_1.Logger.warn("Failed to publish suspicious login event", {
                    userId: user.id,
                    error: err.message,
                }));
            }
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
                select: {
                    email: true,
                    role: true,
                    isDemo: true,
                    demoExpiresAt: true,
                    isActive: true,
                },
            });
            if (!globalUser || !globalUser.isActive)
                throw new Error("User not found");
            if (globalUser.isDemo) {
                if (!globalUser.demoExpiresAt ||
                    globalUser.demoExpiresAt <= new Date()) {
                    throw new Error("Demo session expired");
                }
            }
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
            const accessToken = this.generateAccessToken({
                userId: session.id,
                email: globalUser.email,
                role: globalUser.role,
                ...(globalUser.isDemo
                    ? {
                        isDemo: true,
                        demoExpiresAt: globalUser.demoExpiresAt?.toISOString(),
                    }
                    : {}),
            });
            return {
                accessToken: accessToken,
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
    async seedDemoMerchant(userId) {
        await this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: {
                    userId,
                },
            });
            if (!merchant)
                throw new Error("Demo merchant not found");
            const now = new Date();
            const actor1 = await db.paymentActor.create({
                data: {
                    deviceFingerprint: "demo-device-001",
                    ipAddress: "81.17.42.10",
                    country: "GB",
                    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
                    totalPaid: 125.0,
                    transactionCount: 1,
                    riskScore: 12,
                    riskLevel: "LOW",
                    firstSeenAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
                    lastSeenAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
                },
            });
            const actor2 = await db.paymentActor.create({
                data: {
                    deviceFingerprint: "demo-device-002",
                    ipAddress: "185.44.91.21",
                    country: "DE",
                    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                    totalPaid: 42.0,
                    transactionCount: 1,
                    riskScore: 18,
                    riskLevel: "LOW",
                    firstSeenAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
                    lastSeenAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
                },
            });
            const actor3 = await db.paymentActor.create({
                data: {
                    deviceFingerprint: "demo-device-003",
                    ipAddress: "103.81.22.14",
                    country: "FR",
                    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
                    totalPaid: 0,
                    transactionCount: 1,
                    riskScore: 78,
                    riskLevel: "HIGH",
                    firstSeenAt: new Date(now.getTime() - 8 * 60 * 60 * 1000),
                    lastSeenAt: new Date(now.getTime() - 8 * 60 * 60 * 1000),
                },
            });
            const successfulIntent = await db.paymentIntent.create({
                data: {
                    merchantId: merchant.id,
                    paymentActorId: actor1.id,
                    amount: 125.0,
                    currency: "EUR",
                    description: "Premium subscription",
                    environment: "TEST",
                    status: "SUCCEEDED",
                    paymentMethod: "CARD",
                    paymentType: "ONE_TIME",
                    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
                    confirmedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
                    processingStartedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
                    capturedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
                    riskSnapshot: {
                        score: 12,
                        level: "LOW",
                        signals: ["Known device", "Low velocity", "Trusted geography"],
                    },
                    metadata: {
                        demo: true,
                        scenario: "successful_payment_with_refund",
                    },
                },
            });
            const successfulIntent2 = await db.paymentIntent.create({
                data: {
                    merchantId: merchant.id,
                    paymentActorId: actor2.id,
                    amount: 42.0,
                    currency: "EUR",
                    description: "Product purchase",
                    environment: "TEST",
                    status: "SUCCEEDED",
                    paymentMethod: "CARD",
                    paymentType: "ONE_TIME",
                    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
                    confirmedAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
                    processingStartedAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
                    capturedAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
                    riskSnapshot: {
                        score: 18,
                        level: "LOW",
                        signals: ["Known device", "Normal velocity", "Expected geography"],
                    },
                    metadata: {
                        demo: true,
                        scenario: "successful_payment_with_dispute",
                    },
                },
            });
            const failedIntent = await db.paymentIntent.create({
                data: {
                    merchantId: merchant.id,
                    paymentActorId: actor3.id,
                    amount: 89.0,
                    currency: "EUR",
                    description: "Payment declined",
                    environment: "TEST",
                    status: "FAILED",
                    paymentMethod: "CARD",
                    paymentType: "ONE_TIME",
                    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
                    confirmedAt: new Date(now.getTime() - 8 * 60 * 60 * 1000),
                    metadata: {
                        demo: true,
                        scenario: "high_risk_payment_blocked",
                    },
                },
            });
            const transaction1 = await db.transaction.create({
                data: {
                    paymentIntentId: successfulIntent.id,
                    merchantId: merchant.id,
                    paymentActorId: actor1.id,
                    amount: 125.0,
                    fee: 3.13,
                    netAmount: 121.87,
                    refundedAmount: 25.0,
                    currency: "EUR",
                    environment: "TEST",
                    status: "PARTIALLY_REFUNDED",
                    paymentMethod: "CARD",
                    paymentType: "ONE_TIME",
                    cardLast4: "4242",
                    cardBrand: "visa",
                    isFraud: false,
                    riskScore: 12,
                    riskLevel: "LOW",
                    provider: "STRIPE",
                    metadata: {
                        demo: true,
                        refundAmount: 25.0,
                        remainingAmount: 100.0,
                    },
                    processedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
                },
            });
            const transaction2 = await db.transaction.create({
                data: {
                    paymentIntentId: successfulIntent2.id,
                    merchantId: merchant.id,
                    paymentActorId: actor2.id,
                    amount: 42.0,
                    fee: 1.05,
                    netAmount: 40.95,
                    refundedAmount: 0,
                    currency: "EUR",
                    environment: "TEST",
                    status: "DISPUTE_OPEN",
                    paymentMethod: "CARD",
                    paymentType: "ONE_TIME",
                    cardLast4: "1881",
                    cardBrand: "mastercard",
                    isFraud: false,
                    riskScore: 18,
                    riskLevel: "LOW",
                    provider: "STRIPE",
                    metadata: {
                        demo: true,
                        disputeAmount: 42.0,
                    },
                    processedAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
                },
            });
            const transaction3 = await db.transaction.create({
                data: {
                    paymentIntentId: failedIntent.id,
                    merchantId: merchant.id,
                    paymentActorId: actor3.id,
                    amount: 89.0,
                    fee: 0,
                    netAmount: 0,
                    refundedAmount: 0,
                    currency: "EUR",
                    environment: "TEST",
                    status: "FAILED",
                    paymentMethod: "CARD",
                    paymentType: "ONE_TIME",
                    cardLast4: "5556",
                    cardBrand: "visa",
                    isFraud: false,
                    riskScore: 78,
                    riskLevel: "HIGH",
                    failureReason: "Payment blocked by risk engine",
                    failureCode: "HIGH_RISK",
                    provider: "STRIPE",
                    metadata: {
                        demo: true,
                        blockedBy: "RISK_ENGINE",
                    },
                    processedAt: new Date(now.getTime() - 8 * 60 * 60 * 1000),
                },
            });
            await db.riskScore.createMany({
                data: [
                    {
                        paymentIntentId: successfulIntent.id,
                        paymentActorId: actor1.id,
                        phase: "TRANSACTION",
                        score: 12,
                        level: "LOW",
                        amountScore: 5,
                        velocityScore: 2,
                        deviceScore: 1,
                        ipScore: 2,
                        locationScore: 2,
                        actorHistoryScore: 0,
                        merchantScore: 0,
                        rulesTriggered: [],
                        signals: {
                            deviceFamiliarity: "KNOWN",
                            ipReputation: "GOOD",
                            velocity: "NORMAL",
                            geography: "EXPECTED",
                            anomaly: false,
                        },
                        ipAddress: "81.17.42.10",
                        country: "GB",
                        deviceFingerprint: "demo-device-001",
                    },
                    {
                        paymentIntentId: successfulIntent2.id,
                        paymentActorId: actor2.id,
                        phase: "TRANSACTION",
                        score: 18,
                        level: "LOW",
                        amountScore: 8,
                        velocityScore: 3,
                        deviceScore: 2,
                        ipScore: 2,
                        locationScore: 3,
                        actorHistoryScore: 0,
                        merchantScore: 0,
                        rulesTriggered: [],
                        signals: {
                            deviceFamiliarity: "KNOWN",
                            ipReputation: "GOOD",
                            velocity: "NORMAL",
                            geography: "EXPECTED",
                            anomaly: false,
                        },
                        ipAddress: "185.44.91.21",
                        country: "DE",
                        deviceFingerprint: "demo-device-002",
                    },
                    {
                        paymentIntentId: failedIntent.id,
                        paymentActorId: actor3.id,
                        phase: "TRANSACTION",
                        score: 78,
                        level: "HIGH",
                        amountScore: 15,
                        velocityScore: 22,
                        deviceScore: 18,
                        ipScore: 12,
                        locationScore: 11,
                        actorHistoryScore: 0,
                        merchantScore: 0,
                        rulesTriggered: [
                            "UNFAMILIAR_DEVICE",
                            "ELEVATED_VELOCITY",
                            "IP_RISK",
                        ],
                        signals: {
                            deviceFamiliarity: "NEW",
                            ipReputation: "SUSPICIOUS",
                            velocity: "ELEVATED",
                            geography: "UNUSUAL",
                            anomaly: true,
                        },
                        ipAddress: "103.81.22.14",
                        country: "FR",
                        deviceFingerprint: "demo-device-003",
                    },
                ],
            });
            await db.paymentEvent.createMany({
                data: [
                    {
                        paymentIntentId: successfulIntent.id,
                        transactionId: transaction1.id,
                        merchantId: merchant.id,
                        type: "INTENT_CREATED",
                        source: "API",
                        status: "SUCCEEDED",
                        message: "Payment intent created",
                        occurredAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
                    },
                    {
                        paymentIntentId: successfulIntent.id,
                        transactionId: transaction1.id,
                        merchantId: merchant.id,
                        type: "INTENT_CONFIRMED",
                        source: "API",
                        status: "SUCCEEDED",
                        message: "Payment intent confirmed",
                        occurredAt: new Date(now.getTime() - 2 * 60 * 60 * 1000 + 500),
                    },
                    {
                        paymentIntentId: successfulIntent.id,
                        transactionId: transaction1.id,
                        merchantId: merchant.id,
                        type: "RISK_STARTED",
                        source: "RISK_ENGINE",
                        status: "SUCCEEDED",
                        message: "Risk assessment started",
                        occurredAt: new Date(now.getTime() - 2 * 60 * 60 * 1000 + 750),
                    },
                    {
                        paymentIntentId: successfulIntent.id,
                        transactionId: transaction1.id,
                        merchantId: merchant.id,
                        type: "RISK_COMPLETED",
                        source: "RISK_ENGINE",
                        status: "SUCCEEDED",
                        message: "Low-risk payment approved",
                        occurredAt: new Date(now.getTime() - 2 * 60 * 60 * 1000 + 1000),
                    },
                    {
                        paymentIntentId: successfulIntent.id,
                        transactionId: transaction1.id,
                        merchantId: merchant.id,
                        type: "PROVIDER_REQUEST",
                        source: "GATEWAY",
                        status: "SUCCEEDED",
                        provider: "STRIPE",
                        message: "Payment request sent to provider",
                        occurredAt: new Date(now.getTime() - 2 * 60 * 60 * 1000 + 1500),
                    },
                    {
                        paymentIntentId: successfulIntent.id,
                        transactionId: transaction1.id,
                        merchantId: merchant.id,
                        type: "PROVIDER_RESPONSE",
                        source: "GATEWAY",
                        status: "SUCCEEDED",
                        provider: "STRIPE",
                        message: "Provider approved payment",
                        occurredAt: new Date(now.getTime() - 2 * 60 * 60 * 1000 + 2500),
                    },
                    {
                        paymentIntentId: successfulIntent.id,
                        transactionId: transaction1.id,
                        merchantId: merchant.id,
                        type: "PAYMENT_SUCCEEDED",
                        source: "GATEWAY",
                        status: "SUCCEEDED",
                        provider: "STRIPE",
                        message: "Payment completed successfully",
                        occurredAt: new Date(now.getTime() - 2 * 60 * 60 * 1000 + 3000),
                    },
                    {
                        paymentIntentId: successfulIntent2.id,
                        transactionId: transaction2.id,
                        merchantId: merchant.id,
                        type: "INTENT_CREATED",
                        source: "API",
                        status: "SUCCEEDED",
                        message: "Payment intent created",
                        occurredAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
                    },
                    {
                        paymentIntentId: successfulIntent2.id,
                        transactionId: transaction2.id,
                        merchantId: merchant.id,
                        type: "INTENT_CONFIRMED",
                        source: "API",
                        status: "SUCCEEDED",
                        message: "Payment intent confirmed",
                        occurredAt: new Date(now.getTime() - 5 * 60 * 60 * 1000 + 500),
                    },
                    {
                        paymentIntentId: successfulIntent2.id,
                        transactionId: transaction2.id,
                        merchantId: merchant.id,
                        type: "RISK_STARTED",
                        source: "RISK_ENGINE",
                        status: "SUCCEEDED",
                        message: "Risk assessment started",
                        occurredAt: new Date(now.getTime() - 5 * 60 * 60 * 1000 + 750),
                    },
                    {
                        paymentIntentId: successfulIntent2.id,
                        transactionId: transaction2.id,
                        merchantId: merchant.id,
                        type: "RISK_COMPLETED",
                        source: "RISK_ENGINE",
                        status: "SUCCEEDED",
                        message: "Low-risk payment approved",
                        occurredAt: new Date(now.getTime() - 5 * 60 * 60 * 1000 + 1000),
                    },
                    {
                        paymentIntentId: successfulIntent2.id,
                        transactionId: transaction2.id,
                        merchantId: merchant.id,
                        type: "PROVIDER_REQUEST",
                        source: "GATEWAY",
                        status: "SUCCEEDED",
                        provider: "STRIPE",
                        message: "Payment request sent to provider",
                        occurredAt: new Date(now.getTime() - 5 * 60 * 60 * 1000 + 1500),
                    },
                    {
                        paymentIntentId: successfulIntent2.id,
                        transactionId: transaction2.id,
                        merchantId: merchant.id,
                        type: "PROVIDER_RESPONSE",
                        source: "GATEWAY",
                        status: "SUCCEEDED",
                        provider: "STRIPE",
                        message: "Provider approved payment",
                        occurredAt: new Date(now.getTime() - 5 * 60 * 60 * 1000 + 2500),
                    },
                    {
                        paymentIntentId: successfulIntent2.id,
                        transactionId: transaction2.id,
                        merchantId: merchant.id,
                        type: "PAYMENT_SUCCEEDED",
                        source: "GATEWAY",
                        status: "SUCCEEDED",
                        provider: "STRIPE",
                        message: "Payment completed successfully",
                        occurredAt: new Date(now.getTime() - 5 * 60 * 60 * 1000 + 3000),
                    },
                    {
                        paymentIntentId: failedIntent.id,
                        transactionId: transaction3.id,
                        merchantId: merchant.id,
                        type: "INTENT_CREATED",
                        source: "API",
                        status: "SUCCEEDED",
                        message: "Payment intent created",
                        occurredAt: new Date(now.getTime() - 8 * 60 * 60 * 1000),
                    },
                    {
                        paymentIntentId: failedIntent.id,
                        transactionId: transaction3.id,
                        merchantId: merchant.id,
                        type: "INTENT_CONFIRMED",
                        source: "API",
                        status: "SUCCEEDED",
                        message: "Payment intent confirmed",
                        occurredAt: new Date(now.getTime() - 8 * 60 * 60 * 1000 + 500),
                    },
                    {
                        paymentIntentId: failedIntent.id,
                        transactionId: transaction3.id,
                        merchantId: merchant.id,
                        type: "RISK_STARTED",
                        source: "RISK_ENGINE",
                        status: "SUCCEEDED",
                        message: "Risk assessment started",
                        occurredAt: new Date(now.getTime() - 8 * 60 * 60 * 1000 + 750),
                    },
                    {
                        paymentIntentId: failedIntent.id,
                        transactionId: transaction3.id,
                        merchantId: merchant.id,
                        type: "RISK_COMPLETED",
                        source: "RISK_ENGINE",
                        status: "SUCCEEDED",
                        message: "High-risk payment detected",
                        occurredAt: new Date(now.getTime() - 8 * 60 * 60 * 1000 + 1000),
                    },
                    {
                        paymentIntentId: failedIntent.id,
                        transactionId: transaction3.id,
                        merchantId: merchant.id,
                        type: "PAYMENT_FAILED",
                        source: "RISK_ENGINE",
                        status: "FAILED",
                        message: "Payment blocked by risk engine",
                        occurredAt: new Date(now.getTime() - 8 * 60 * 60 * 1000 + 2000),
                    },
                    {
                        paymentIntentId: successfulIntent.id,
                        transactionId: transaction1.id,
                        merchantId: merchant.id,
                        type: "REFUND_CREATED",
                        source: "API",
                        status: "SUCCEEDED",
                        provider: "STRIPE",
                        message: "Partial refund created for €25.00",
                        occurredAt: new Date(now.getTime() - 60 * 60 * 1000 - 2000),
                    },
                    {
                        paymentIntentId: successfulIntent.id,
                        transactionId: transaction1.id,
                        merchantId: merchant.id,
                        type: "REFUND_SUCCEEDED",
                        source: "GATEWAY",
                        status: "SUCCEEDED",
                        provider: "STRIPE",
                        message: "Partial refund of €25.00 completed",
                        occurredAt: new Date(now.getTime() - 60 * 60 * 1000),
                    },
                    {
                        paymentIntentId: successfulIntent2.id,
                        transactionId: transaction2.id,
                        merchantId: merchant.id,
                        type: "DISPUTE_OPENED",
                        source: "WEBHOOK",
                        status: "SUCCEEDED",
                        provider: "STRIPE",
                        message: "Customer opened a €42.00 dispute",
                        occurredAt: new Date(now.getTime() - 90 * 60 * 1000),
                    },
                ],
            });
            const refund = await db.refund.create({
                data: {
                    transactionId: transaction1.id,
                    merchantId: merchant.id,
                    amount: 25.0,
                    reason: "Customer requested partial refund",
                    notes: "Demo partial refund",
                    environment: "TEST",
                    status: "SUCCEEDED",
                    provider: "STRIPE",
                    processedAt: new Date(now.getTime() - 60 * 60 * 1000),
                },
            });
            await db.dispute.create({
                data: {
                    transactionId: transaction2.id,
                    merchantId: merchant.id,
                    amount: 42.0,
                    reason: "Product not received",
                    environment: "TEST",
                    status: "OPEN",
                    provider: "STRIPE",
                },
            });
            await db.webhook.createMany({
                data: [
                    {
                        merchantId: merchant.id,
                        transactionId: transaction1.id,
                        event: "payment.succeeded",
                        payload: {
                            demo: true,
                            transactionId: transaction1.id,
                            amount: 125.0,
                            currency: "EUR",
                        },
                        environment: "TEST",
                        status: "SUCCEEDED",
                        attempts: 1,
                        succeededAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
                    },
                    {
                        merchantId: merchant.id,
                        transactionId: transaction2.id,
                        event: "payment.succeeded",
                        payload: {
                            demo: true,
                            transactionId: transaction2.id,
                            amount: 42.0,
                            currency: "EUR",
                        },
                        environment: "TEST",
                        status: "SUCCEEDED",
                        attempts: 1,
                        succeededAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
                    },
                    {
                        merchantId: merchant.id,
                        transactionId: transaction3.id,
                        event: "payment.failed",
                        payload: {
                            demo: true,
                            transactionId: transaction3.id,
                            amount: 89.0,
                            currency: "EUR",
                            riskScore: 78,
                            failureCode: "HIGH_RISK",
                        },
                        environment: "TEST",
                        status: "FAILED",
                        attempts: 3,
                        errorMessage: "Demo endpoint unavailable",
                    },
                    {
                        merchantId: merchant.id,
                        transactionId: transaction1.id,
                        event: "refund.succeeded",
                        payload: {
                            demo: true,
                            transactionId: transaction1.id,
                            refundId: refund.id,
                            amount: 25.0,
                            currency: "EUR",
                        },
                        environment: "TEST",
                        status: "SUCCEEDED",
                        attempts: 1,
                        succeededAt: new Date(now.getTime() - 60 * 60 * 1000),
                    },
                    {
                        merchantId: merchant.id,
                        transactionId: transaction2.id,
                        event: "dispute.opened",
                        payload: {
                            demo: true,
                            transactionId: transaction2.id,
                            amount: 42.0,
                            currency: "EUR",
                            reason: "Product not received",
                        },
                        environment: "TEST",
                        status: "SUCCEEDED",
                        attempts: 1,
                        succeededAt: new Date(now.getTime() - 90 * 60 * 1000),
                    },
                ],
            });
            await db.balanceLog.createMany({
                data: [
                    {
                        merchantId: merchant.id,
                        amount: 125.0,
                        balanceBefore: 0,
                        balanceAfter: 125.0,
                        environment: "TEST",
                        reason: "Demo payment",
                        metadata: {
                            demo: true,
                            transactionId: transaction1.id,
                            paymentIntentId: successfulIntent.id,
                        },
                        createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
                    },
                    {
                        merchantId: merchant.id,
                        amount: 42.0,
                        balanceBefore: 125.0,
                        balanceAfter: 167.0,
                        environment: "TEST",
                        reason: "Demo payment",
                        metadata: {
                            demo: true,
                            transactionId: transaction2.id,
                            paymentIntentId: successfulIntent2.id,
                        },
                        createdAt: new Date(now.getTime() - 5 * 60 * 60 * 1000),
                    },
                    {
                        merchantId: merchant.id,
                        amount: -25.0,
                        balanceBefore: 167.0,
                        balanceAfter: 142.0,
                        environment: "TEST",
                        reason: "Demo refund",
                        metadata: {
                            demo: true,
                            transactionId: transaction1.id,
                            refundId: refund.id,
                            refundAmount: 25.0,
                        },
                        createdAt: new Date(now.getTime() - 60 * 60 * 1000),
                    },
                ],
            });
            await db.merchant.update({
                where: {
                    id: merchant.id,
                },
                data: {
                    testBalance: 142.0,
                    liveBalance: 0,
                    heldBalance: 0,
                },
            });
        });
    }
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
