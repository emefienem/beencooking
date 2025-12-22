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
import { UserRole } from "@shared/generated/prisma";

export class AuthService {
  private static readonly ACCESS_TOKEN_EXPIRY = "15m";
  private static readonly REFRESH_TOKEN_EXPIRY_DAYS = 7;
  private static readonly RESET_TOKEN_EXPIRY = 60 * 60; // 1 hour
  private static readonly JWT_SECRET = process.env.JWT_SECRET!;

  constructor(
    private kafkaProducer: KafkaProducer,
    private redisClient: RedisClient,
    private shardRouter: ShardRouter
  ) {}

  // ==================== REGISTER ====================
  async register(input: RegisterInput, correlationId: string) {
    const { email, password, role, businessName, firstName, lastName } = input;

    try {
      const userId = crypto.randomUUID();

      // check if user exists - use shard router
      const existingUser = await this.shardRouter.executeOnAnyShard(
        async (db) => {
          return db.user.findUnique({
            where: { email },
          });
        }
      );

      if (existingUser) {
        throw new Error("Email already registered");
      }

      // Validate merchant requirements
      if (role === "MERCHANT" && !businessName) {
        throw new Error("Business name required for merchants");
      }

      // Hash password
      const passwordHash = await bcrypt.hash(password, 12);

      // Create user with related profile - distributed across shards
      const user = await this.shardRouter.executeOnShard(userId, async (db) => {
        return db.user.create({
          data: {
            id: userId,
            email,
            passwordHash,
            role,
            ...(role === "MERCHANT" && {
              merchant: {
                create: {
                  businessName: businessName!,
                  // businessEmail: businessEmail ?? email,
                  testBalance: 0,
                  liveBalance: 0,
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
          include: {
            merchant: true,
            // customer: true,
          },
        });
      });

      // Publish event to Kafka
      // await this.kafkaProducer.publishUserRegistered(
      //   user.id,
      //   user.email,
      //   user.role,
      //   correlationId
      // );

      AuditLogger.audit("User registered", {
        userId: user.id,
        email: user.email,
        role: user.role,
        correlationId,
        shardIndex: this.shardRouter.getShardIndex(email), // Log which shard
      });

      return {
        userId: user.id,
        email: user.email,
        role: user.role,
      };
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
    userAgent?: string
  ) {
    const {
      email,
      password,
      twoFactorCode,
      deviceFingerprint,
      deviceName,
      deviceType,
    } = input;

    try {
      const user = await this.shardRouter.executeOnAnyShard(async (db) => {
        return db.user.findUnique({
          where: { email },
          include: {
            merchant: true,
            customer: true,
          },
        });
      });

      if (!user || !user.isActive) {
        SecurityLogger.loginAttempt(email, false, ipAddress);
        throw new Error("Invalid credentials");
      }

      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.passwordHash);
      if (!isValidPassword) {
        SecurityLogger.loginAttempt(email, false, ipAddress);
        throw new Error("Invalid credentials");
      }

      // Check 2FA if enabled
      if (user.twoFactorEnabled) {
        if (!twoFactorCode) {
          return {
            requires2FA: true,
            userId: user.id,
          };
        }

        const isValid = speakeasy.totp.verify({
          secret: user.twoFactorSecret!,
          encoding: "base32",
          token: twoFactorCode,
          window: 2,
        });

        if (!isValid) {
          SecurityLogger.loginAttempt(email, false, ipAddress);
          throw new Error("Invalid 2FA code");
        }
      }

      // Handle device management - use user.id as sharding key for related data
      let device: any;
      if (deviceFingerprint) {
        device = await this.shardRouter.executeOnShard(user.id, async (db) => {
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
          } else {
            return await db.device.create({
              data: {
                userId: user.id,
                deviceName: deviceName || "Unknown Device",
                deviceType: deviceType || "desktop",
                fingerprint: deviceFingerprint,
                lastUsedAt: new Date(),
              },
            });
          }
        });
      }

      // Generate tokens
      const accessToken = this.generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
      });

      const refreshToken = crypto.randomBytes(40).toString("hex");
      const refreshTokenExpiry = new Date();
      refreshTokenExpiry.setDate(
        refreshTokenExpiry.getDate() + AuthService.REFRESH_TOKEN_EXPIRY_DAYS
      );

      // Store session in Redis AND database - use user.id as sharding key
      await Promise.all([
        // Store in Redis for fast access
        this.redisClient.setSession(
          user.id,
          refreshToken,
          {
            userId: user.id,
            email: user.email,
            role: user.role,
            deviceId: device?.id,
            ipAddress,
            userAgent,
          },
          AuthService.REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60
        ),
        // Store in database for persistence - use shard router
        this.shardRouter.executeOnShard(user.id, async (db) => {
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

      // update last login - use shard router
      await this.shardRouter.executeOnShard(user.id, async (db) => {
        return db.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });
      });

      // Publish event to Kafka
      // await this.kafkaProducer.publishUserLoggedIn(
      //   user.id,
      //   user.email,
      //   ipAddress || "unknown",
      //   device?.id || "unknown",
      //   correlationId
      // );

      AuditLogger.audit("user.login", {
        userId: user.id,
        email: user.email,
        ipAddress,
        deviceId: device?.id,
        correlationId,
      });

      return {
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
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
      // Try Redis first (faster)
      const cachedSession = await this.redisClient.getSession(
        "*",
        refreshToken
      );

      let userId: string;
      let email: string;
      let role: UserRole;
      let shardingKey: string | undefined;

      if (cachedSession) {
        userId = cachedSession.userId;
        email = cachedSession.email;
        role = cachedSession.role;
        shardingKey = cachedSession.shardingKey || userId;
      } else {
        // we need to find which shard has this session
        // we'll check all shards (this is the trade-off for session lookup)
        let session = null;

        for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
          const db = this.shardRouter.shards.get(i);
          if (!db) continue;

          session = await db.session.findUnique({
            where: { refreshToken },
            include: { user: true },
          });

          if (session) break;
        }

        if (!session || session.expiresAt < new Date()) {
          throw new Error("Invalid or expired refresh token");
        }

        userId = session.user.id;
        email = session.user.email;
        role = session.user.role;
      }

      // generate new tokens (token rotation)
      const newAccessToken = this.generateAccessToken({
        userId,
        email,
        role,
      });

      const newRefreshToken = crypto.randomBytes(40).toString("hex");
      const newExpiry = new Date();
      newExpiry.setDate(
        newExpiry.getDate() + AuthService.REFRESH_TOKEN_EXPIRY_DAYS
      );

      // update both Redis and database
      await Promise.all([
        this.redisClient.deleteSession(userId, refreshToken),
        this.redisClient.setSession(
          userId,
          newRefreshToken,
          {
            userId,
            email,
            role,
            shardingKey: userId /* Store the sharding key */,
          },
          AuthService.REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60
        ),
        // Update session in the correct shard
        (async () => {
          for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
            const db = this.shardRouter.shards.get(i);
            if (!db) continue;

            const updated = await db.session.updateMany({
              where: { refreshToken },
              data: {
                refreshToken: newRefreshToken,
                expiresAt: newExpiry,
              },
            });

            if (updated.count > 0) {
              break; // Found and updated the session
            }
          }
        })(),
      ]);

      AuditLogger.audit("token.refreshed", {
        userId,
        correlationId,
        shardIndex: this.shardRouter.getShardIndex(userId),
      });

      return {
        accessToken: newAccessToken,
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

  // ==================== LOGOUT ====================
  async logout(refreshToken: string, correlationId: string) {
    try {
      // find session across all shards
      let session = null;

      for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
        const db = this.shardRouter.shards.get(i);
        if (!db) continue;

        session = await db.session.findUnique({
          where: { refreshToken },
        });

        if (session) break;
      }

      if (session) {
        // Delete from both Redis and database
        await Promise.all([
          this.redisClient.deleteSession(session.userId, refreshToken),
          (async () => {
            for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
              const db = this.shardRouter.shards.get(i);
              if (!db) continue;

              const deleted = await db.session.deleteMany({
                where: { refreshToken },
              });

              if (deleted.count > 0) {
                break; // found and deleted the session
              }
            }
          })(),
        ]);

        AuditLogger.audit("user.logout", {
          userId: session.userId,
          correlationId,
          shardIndex: this.shardRouter.getShardIndex(session.userId),
        });
      }
    } catch (error: any) {
      Logger.error("Logout failed", {
        error: error.message,
        correlationId,
      });
      // don't throw error for logout failures
    }
  }

  async logoutAllDevices(userId: string) {
    try {
      // delete from database - use the correct shard
      await this.shardRouter.executeOnShard(userId, async (db) => {
        return db.session.deleteMany({
          where: { userId },
        });
      });

      // delete from redis
      await this.redisClient.deleteAllSessions(userId);

      AuditLogger.audit("user.logout_all", {
        userId,
        shardIndex: this.shardRouter.getShardIndex(userId),
      });
    } catch (error: any) {
      Logger.error("Logout all devices failed", {
        userId,
        error: error.message,
      });
      throw error;
    }
  }

  // ==================== PASSWORD RESET ====================
  async requestPasswordReset(email: string, correlationId: string) {
    try {
      // find user using shard router
      const user = await this.shardRouter.executeOnAnyShard(async (db) => {
        return db.user.findUnique({
          where: { email },
        });
      });

      if (!user) {
        // don't reveal if email exists
        return { success: true };
      }

      const token = crypto.randomBytes(32).toString("hex");
      const hashedToken = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
      const expiresAt = new Date(
        Date.now() + AuthService.RESET_TOKEN_EXPIRY * 1000
      );

      // create reset token in the same shard as the user
      await this.shardRouter.executeOnShard(user.id, async (db) => {
        return db.passwordReset.create({
          data: {
            userId: user.id,
            token: hashedToken,
            expiresAt,
          },
        });
      });

      // TODO: Send email with reset link
      // const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
      // await EmailService.sendPasswordReset(email, resetLink);

      AuditLogger.audit("password.reset_requested", {
        userId: user.id,
        email,
        correlationId,
        shardIndex: this.shardRouter.getShardIndex(email),
      });

      return { success: true, token }; // in production, send via email and remove token from return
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
    correlationId: string
  ) {
    try {
      const hashedToken = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");

      // find reset record across all shards
      let resetRecord = null;

      for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
        const db = this.shardRouter.shards.get(i);
        if (!db) continue;

        resetRecord = await db.passwordReset.findFirst({
          where: {
            token: hashedToken,
            used: false,
            expiresAt: { gte: new Date() },
          },
          include: { user: true },
        });

        if (resetRecord) break;
      }

      if (!resetRecord) {
        throw new Error("Invalid or expired reset token");
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);

      // perform operations in the correct shard
      await this.shardRouter.executeOnShard(resetRecord.userId, async (db) => {
        return db.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: resetRecord!.userId },
            data: { passwordHash },
          });

          await tx.passwordReset.update({
            where: { id: resetRecord!.id },
            data: { used: true },
          });

          await tx.session.deleteMany({
            where: { userId: resetRecord!.userId },
          });

          return true;
        });
      });

      // invalidate all sessions in Redis
      await this.redisClient.deleteAllSessions(resetRecord.userId);

      AuditLogger.audit("password.reset", {
        userId: resetRecord.userId,
        correlationId,
        shardIndex: this.shardRouter.getShardIndex(resetRecord.userId),
      });

      return { success: true };
    } catch (error: any) {
      Logger.error("Password reset failed", {
        error: error.message,
        correlationId,
      });
      throw error;
    }
  }

  // ==================== 2FA ====================
  async setup2FA(userId: string, correlationId: string) {
    try {
      const secret = speakeasy.generateSecret({
        name: "Payment System",
        length: 32,
      });

      await this.shardRouter.executeOnShard(userId, async (db) => {
        return db.user.update({
          where: { id: userId },
          data: { twoFactorSecret: secret.base32 },
        });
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
      const user = await this.shardRouter.executeOnShard(userId, async (db) => {
        return db.user.findUnique({
          where: { id: userId },
        });
      });

      if (!user?.twoFactorSecret) {
        throw new Error("2FA not set up");
      }

      const isValid = speakeasy.totp.verify({
        secret: user.twoFactorSecret,
        encoding: "base32",
        token,
        window: 2,
      });

      if (!isValid) {
        throw new Error("Invalid verification code");
      }

      await this.shardRouter.executeOnShard(userId, async (db) => {
        return db.user.update({
          where: { id: userId },
          data: { twoFactorEnabled: true },
        });
      });

      // publish event
      // await this.kafkaProducer.publish2FAEnabled(userId, correlationId);

      SecurityLogger.twoFactorEnabled(userId);
      AuditLogger.audit("2fa.enabled", {
        userId,
        correlationId,
        shardIndex: this.shardRouter.getShardIndex(userId),
      });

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
      const user = await this.shardRouter.executeOnShard(userId, async (db) => {
        return db.user.findUnique({
          where: { id: userId },
        });
      });

      if (!user?.twoFactorEnabled) {
        throw new Error("2FA not enabled");
      }

      const isValid = speakeasy.totp.verify({
        secret: user.twoFactorSecret!,
        encoding: "base32",
        token,
        window: 2,
      });

      if (!isValid) throw new Error("Invalid verification code");

      await this.shardRouter.executeOnShard(userId, async (db) => {
        return db.user.update({
          where: { id: userId },
          data: {
            twoFactorEnabled: false,
            twoFactorSecret: null,
          },
        });
      });

      SecurityLogger.twoFactorDisabled(userId);
      AuditLogger.audit("2fa.disabled", {
        userId,
        correlationId,
        shardIndex: this.shardRouter.getShardIndex(userId),
      });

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

  async getUserDevices(userId: string) {
    try {
      return await this.shardRouter.executeOnShard(userId, async (db) => {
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
      await this.shardRouter.executeOnShard(userId, async (db) => {
        return db.device.update({
          where: {
            id: deviceId,
            userId, // ensure user owns device
          },
          data: { isTrusted: true },
        });
      });

      AuditLogger.audit("device.trusted", {
        userId,
        deviceId,
        shardIndex: this.shardRouter.getShardIndex(userId),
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
      await this.shardRouter.executeOnShard(userId, async (db) => {
        // delete sessions for this device
        await db.session.deleteMany({
          where: {
            userId,
            deviceId,
          },
        });

        // Delete device
        await db.device.delete({
          where: {
            id: deviceId,
            userId,
          },
        });

        return true;
      });

      AuditLogger.audit("device.removed", {
        userId,
        deviceId,
        shardIndex: this.shardRouter.getShardIndex(userId),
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
