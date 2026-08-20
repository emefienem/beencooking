// backend/services/auth/src/service/auth.service.ts
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import speakeasy from "speakeasy";
import crypto from "crypto";
import { KafkaProducer } from "../kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
import { LoginInput, RegisterInput, TokenPayload } from "../types/auth.types";
import { AuditLogger, SecurityLogger, Logger } from "@shared/logger/logger";
import { GlobalPrisma } from "@shared/database/global-prisma";
import { CountryService } from "@shared/domain/country/country.config";
import { extractDeviceName, inferDeviceType } from "@shared/utils/helper";
import { Environment } from "@shared/generated/prisma";

export class AuthService {
  private static readonly ACCESS_TOKEN_EXPIRY = "15m";
  private static readonly REFRESH_TOKEN_EXPIRY_DAYS = 7;
  private static readonly RESET_TOKEN_EXPIRY = 60 * 60; // 1 hour
  private static readonly JWT_SECRET = process.env.JWT_SECRET!;

  constructor(
    private kafka: KafkaProducer,
    private redisClient: RedisClient,
    private shardRouter: ShardRouter,
  ) {}

  // ==================== REGISTER ====================
  async register(input: RegisterInput, correlationId: string) {
    const {
      email,
      password,
      role,
      country,
      businessName,
      firstName,
      lastName,
    } = input;

    try {
      if (!CountryService.isCountryActive(country)) {
        throw new Error(`${country} is not yet supported`);
      }

      const userId = crypto.randomUUID();
      const passwordHash = await bcrypt.hash(password, 12);
      const defaultCurrency = CountryService.getCurrencyForCountry(country);

      // validate merchant requirements
      if (role === "MERCHANT" && !businessName) {
        throw new Error("Business name required for merchants");
      }

      // create global user
      const globalUser = await GlobalPrisma.$transaction(async (tx) => {
        const existing = await tx.globalUser.findUnique({
          where: { email },
        });

        if (existing) throw new Error("Email already registered");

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
                    businessName: businessName!,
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
      } catch (shardError) {
        // rollback global user if shard creation fails
        await GlobalPrisma.globalUser.delete({
          where: { id: userId },
        });
        throw shardError;
      }

      AuditLogger.audit("user.registered", {
        actor: email,
        actorType: "USER",
        userId,
        email,
        role,
        country,
        currency: defaultCurrency,
        environment: Environment.TEST, // registration is always in test initially
        correlationId,
      });

      this.kafka
        .publishUserSignUp({
          userId,
          email,
        })
        .catch((err) =>
          Logger.warn("Failed to publish user.login event", {
            userId,
            error: err.message,
          }),
        );

      return { userId, email, role, country, currency: defaultCurrency };
    } catch (error: any) {
      Logger.error("Registration failed", {
        email,
        error: error.message,
        correlationId,
      });
      throw error;
    }
  }

  // ==================== LOGIN ====================
  async login(
    input: LoginInput,
    correlationId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const { email, password, twoFactorCode, deviceFingerprint } = input;

    try {
      // authenticate via global user
      const globalUser = await GlobalPrisma.globalUser.findUnique({
        where: { email },
      });

      if (!globalUser) {
        SecurityLogger.loginAttempt(email, false, ipAddress);
        throw new Error("Invalid credentials");
      }

      if (!globalUser.isActive) {
        SecurityLogger.loginAttempt(email, false, ipAddress);
        throw new Error("This account is deactivated. Contact support");
      }

      // verify password
      const isValidPassword = await bcrypt.compare(
        password,
        globalUser.passwordHash,
      );
      if (!isValidPassword) {
        SecurityLogger.loginAttempt(email, false, ipAddress);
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

        const isValid = speakeasy.totp.verify({
          secret: globalUser.twoFactorSecret!,
          encoding: "base32",
          token: twoFactorCode,
          window: 2,
        });

        if (!isValid) {
          SecurityLogger.loginAttempt(email, false, ipAddress);
          throw new Error("Invalid 2FA code");
        }
      }

      // fetch profile from sharded User
      const user = await this.shardRouter.executeScoped(
        globalUser.id,
        async (db) => {
          return db.user.findUnique({
            where: { id: globalUser.id },
            include: {
              merchant: true,
              customer: true,
            },
          });
        },
      );

      if (!user) {
        throw new Error("User profile not found");
      }

      const { deviceName } = extractDeviceName(userAgent);

      // device management
      let device: any;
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
              deviceType: inferDeviceType(userAgent),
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

      const refreshToken = crypto.randomBytes(40).toString("hex");
      const refreshTokenExpiry = new Date();
      refreshTokenExpiry.setDate(
        refreshTokenExpiry.getDate() + AuthService.REFRESH_TOKEN_EXPIRY_DAYS,
      );

      // store session (Redis + Sharded DB)
      await Promise.all([
        this.redisClient.setSession(
          user.id,
          refreshToken,
          {
            userId: user.id,
            email: globalUser.email,
            role: user.role,
            deviceId: device?.id,
            ipAddress,
            userAgent,
          },
          AuthService.REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60,
        ),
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

      AuditLogger.audit("user.login", {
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
          .catch((err) =>
            Logger.warn("Failed to publish suspicious login event", {
              userId: user.id,
              error: err.message,
            }),
          );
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
    } catch (error: any) {
      Logger.error("Login failed", {
        email,
        ipAddress,
        error: error.message,
        correlationId,
      });
      throw error;
    }
  }

  // ==================== REFRESH TOKEN ====================
  async refreshToken(refreshToken: string, correlationId: string) {
    try {
      // trying Redis first
      const cachedSession = await this.redisClient.getSession(
        "*",
        refreshToken,
      );

      if (cachedSession) {
        const newAccessToken = this.generateAccessToken({
          userId: cachedSession.userId,
          email: cachedSession.email,
          role: cachedSession.role,
        });

        AuditLogger.audit("token.refreshed", {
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

        if (!session) return null;

        // add 30s clock buffer to avoid drift
        if (session.expiresAt.getTime() + 30000 < Date.now()) return null;

        return { session, db };
      });

      if (!result) throw new Error("Invalid or expired refresh token");

      const { session, db } = result;

      const globalUser = await GlobalPrisma.globalUser.findUnique({
        where: { id: session.userId },
        select: { email: true, role: true },
      });

      if (!globalUser) throw new Error("User not found");

      // rotate tokens
      const newRefreshToken = crypto.randomBytes(40).toString("hex");
      const newExpiry = new Date();
      newExpiry.setDate(
        newExpiry.getDate() + AuthService.REFRESH_TOKEN_EXPIRY_DAYS,
      );

      await Promise.all([
        this.redisClient.setSession(
          session.userId,
          newRefreshToken,
          {
            userId: session.userId,
            email: globalUser.email,
            role: globalUser.role,
          },
          AuthService.REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60,
        ),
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
    } catch (error: any) {
      Logger.error("Token refresh failed", {
        error: error.message,
        correlationId,
      });
      throw error;
    }
  }

  // ==================== PASSWORD RESET ====================
  async requestPasswordReset(email: string, correlationId: string) {
    try {
      const globalUser = await GlobalPrisma.globalUser.findUnique({
        where: { email },
      });

      if (!globalUser) {
        // does not reveal if email does not exist
        return { success: true };
      }

      const token = crypto.randomBytes(32).toString("hex");
      const hashedToken = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
      const expiresAt = new Date(
        Date.now() + AuthService.RESET_TOKEN_EXPIRY * 1000,
      );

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

      AuditLogger.audit("password.reset_requested", {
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
        .catch((err) =>
          Logger.warn("Failed to publish password.reset.requested event", {
            userId: globalUser.id,
            error: err.message,
          }),
        );

      return { success: true, token };
    } catch (error: any) {
      Logger.error("Password reset request failed", {
        email,
        error: error.message,
        correlationId,
      });
      throw error;
    }
  }

  async resetPassword(
    token: string,
    newPassword: string,
    correlationId: string,
  ) {
    try {
      const hashedToken = crypto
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

        if (!resetRecord) return null;
        return { resetRecord, db };
      });

      if (!result) throw new Error("Invalid or expired reset token");

      const { resetRecord, db } = result;
      const globalUser = await GlobalPrisma.globalUser.findUnique({
        where: {
          id: resetRecord.userId,
        },
      });

      if (!globalUser) throw new Error("User not found");

      const passwordHash = await bcrypt.hash(newPassword, 12);

      // update password in GlobalUser
      await GlobalPrisma.globalUser.update({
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

      AuditLogger.audit("password.reset", {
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
        .catch((err) =>
          Logger.warn("Failed to publish password.changed event", {
            userId: resetRecord.userId,
            error: err.message,
          }),
        );

      return { success: true };
    } catch (error: any) {
      Logger.error("Password reset failed", {
        error: error.message,
        correlationId,
      });
      throw error;
    }
  }

  // ==================== 2FA METHODS ====================
  async setup2FA(userId: string, correlationId: string) {
    try {
      const secret = speakeasy.generateSecret({
        name: "Payment System",
        length: 32,
      });

      // store secret in GlobalUser
      await GlobalPrisma.globalUser.update({
        where: { id: userId },
        data: { twoFactorSecret: secret.base32 },
      });

      return {
        secret: secret.base32,
        qrCode: secret.otpauth_url,
      };
    } catch (error: any) {
      Logger.error("2FA setup failed", {
        userId,
        error: error.message,
        correlationId,
      });
      throw error;
    }
  }

  async enable2FA(userId: string, token: string, correlationId: string) {
    try {
      const globalUser = await GlobalPrisma.globalUser.findUnique({
        where: { id: userId },
      });

      if (!globalUser?.twoFactorSecret) {
        throw new Error("2FA not set up");
      }

      const isValid = speakeasy.totp.verify({
        secret: globalUser.twoFactorSecret,
        encoding: "base32",
        token,
        window: 2,
      });

      if (!isValid) {
        throw new Error("Invalid verification code");
      }

      await GlobalPrisma.globalUser.update({
        where: { id: userId },
        data: { twoFactorEnabled: true },
      });

      SecurityLogger.twoFactorEnabled(userId);
      AuditLogger.audit("2fa.enabled", {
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
        .catch((err) =>
          Logger.warn("Failed to publish 2fa.toggled event", {
            userId,
            error: err.message,
          }),
        );

      return { success: true };
    } catch (error: any) {
      Logger.error("2FA enable failed", {
        userId,
        error: error.message,
        correlationId,
      });
      throw error;
    }
  }

  async disable2FA(userId: string, token: string, correlationId: string) {
    try {
      const globalUser = await GlobalPrisma.globalUser.findUnique({
        where: { id: userId },
      });

      if (!globalUser?.twoFactorEnabled) {
        throw new Error("2FA not enabled");
      }

      const isValid = speakeasy.totp.verify({
        secret: globalUser.twoFactorSecret!,
        encoding: "base32",
        token,
        window: 2,
      });

      if (!isValid) throw new Error("Invalid verification code");

      await GlobalPrisma.globalUser.update({
        where: { id: userId },
        data: {
          twoFactorEnabled: false,
          twoFactorSecret: null,
        },
      });

      SecurityLogger.twoFactorDisabled(userId);
      AuditLogger.audit("2fa.disabled", {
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
        .catch((err) =>
          Logger.warn("Failed to publish 2fa.toggled event", {
            userId,
            error: err.message,
          }),
        );

      return { success: true };
    } catch (error: any) {
      Logger.error("2FA disable failed", {
        userId,
        error: error.message,
        correlationId,
      });
      throw error;
    }
  }

  // ==================== LOGOUT ====================
  async logout(refreshToken: string, correlationId: string) {
    try {
      const result = await this.shardRouter.executeGlobal(async (db) => {
        const session = await db.session.findUnique({
          where: { refreshToken },
        });

        if (!session) return null;
        return { session, db };
      });

      if (!result) return;

      const { session, db } = result;

      await Promise.all([
        this.redisClient.deleteSession(session.userId, refreshToken),
        db.session.delete({ where: { id: session.id } }),
      ]);

      AuditLogger.audit("user.logout", {
        actor: "user",
        actorType: "USER",
        userId: session.userId,
        correlationId,
      });
    } catch (error: any) {
      Logger.error("Logout failed", {
        error: error.message,
        correlationId,
      });
    }
  }

  async logoutAllDevices(userId: string) {
    try {
      await this.shardRouter.executeScoped(userId, async (db) => {
        return db.session.deleteMany({
          where: { userId },
        });
      });

      await this.redisClient.deleteAllSessions(userId);

      AuditLogger.audit("user.logout_all", {
        actor: "user",
        actorType: "USER",
        userId,
      });
    } catch (error: any) {
      Logger.error("Logout all devices failed", {
        userId,
        error: error.message,
      });
      throw error;
    }
  }

  // ==================== DEVICE MANAGEMENT ====================
  async getUserDevices(userId: string) {
    try {
      return await this.shardRouter.executeScoped(userId, async (db) => {
        return db.device.findMany({
          where: { userId },
          orderBy: { lastUsedAt: "desc" },
        });
      });
    } catch (error: any) {
      Logger.error("Get devices failed", {
        userId,
        error: error.message,
      });
      throw error;
    }
  }

  async trustDevice(userId: string, deviceId: string) {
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

      AuditLogger.audit("device.trusted", {
        actor: "user",
        actorType: "USER",
        userId,
        deviceId,
      });
      return { success: true };
    } catch (error: any) {
      Logger.error("Trust device failed", {
        userId,
        deviceId,
        error: error.message,
      });
      throw error;
    }
  }

  async removeDevice(userId: string, deviceId: string) {
    try {
      await this.shardRouter.executeScoped(userId, async (db) => {
        await db.session.deleteMany({
          where: { userId, deviceId },
        });

        await db.device.delete({
          where: { id: deviceId, userId },
        });
      });

      AuditLogger.audit("device.removed", {
        actor: "user",
        actorType: "USER",
        userId,
        deviceId,
      });
      return { success: true };
    } catch (error: any) {
      Logger.error("Remove device failed", {
        userId,
        deviceId,
        error: error.message,
      });
      throw error;
    }
  }

  // ==================== UTILITIES ====================
  static verifyAccessToken(token: string): TokenPayload {
    try {
      return jwt.verify(token, AuthService.JWT_SECRET) as TokenPayload;
    } catch (error) {
      throw new Error("Invalid or expired token");
    }
  }

  private generateAccessToken(payload: TokenPayload): string {
    return jwt.sign(payload, AuthService.JWT_SECRET, {
      expiresIn: AuthService.ACCESS_TOKEN_EXPIRY,
    });
  }
}
