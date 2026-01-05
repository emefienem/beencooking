// backend/services/merchant/src/service/apikey.service.ts
import crypto from "crypto";
import { ShardRouter } from "@shared/database/shard-router";
import { SecurityLogger } from "@shared/logger/logger";
import { ApiKeyPolicy } from "@shared/domain/api-keys/api.key.policy";
import { EnvironmentResolver } from "@shared/domain/environment/environment.resolver";
import { ApiKeyEnvironment } from "@shared/generated/prisma";
import { GlobalPrisma } from "@shared/database/global-prisma";

export class ApiKeyService {
  private static shardRouter = new ShardRouter();

  // ==================== INTERNAL HELPERS ====================
  private static generate(prefix: "sk_test" | "sk_live"): string {
    return `${prefix}_${crypto.randomBytes(32).toString("hex")}`;
  }

  private static hash(key: string): string {
    return crypto.createHash("sha256").update(key).digest("hex");
  }

  // ==================== AUTO-GENERATE TEST KEY ====================
  static async generateTestKey(merchantId: string, userId: string) {
    return this.createKey({
      merchantId,
      userId,
      name: "Default Test Key",
      environment: ApiKeyEnvironment.TEST,
      createdBy: "SYSTEM",
    });
  }

  // ==================== AUTO-GENERATE LIVE KEY ====================
  static async generateLiveKey(merchantId: string, userId: string) {
    return this.shardRouter.executeScoped(userId, async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
      });
      if (!merchant) throw new Error("Merchant not found");

      if (!ApiKeyPolicy.canGenerateLiveKey(merchant)) {
        const mode = EnvironmentResolver.resolve(merchant);
        throw new Error(`Cannot generate live key in ${mode} mode`);
      }

      return this.createKey({
        merchantId,
        userId,
        name: "Default Live Key",
        environment: ApiKeyEnvironment.LIVE,
        createdBy: "SYSTEM",
      });
    });
  }

  // ==================== USER-CREATED KEY ====================
  static async createUserKey(
    merchantId: string,
    userId: string,
    name: string,
    environment: ApiKeyEnvironment
  ) {
    return this.shardRouter.executeScoped(userId, async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
      });
      if (!merchant) throw new Error("Merchant not found");

      if (
        environment === ApiKeyEnvironment.LIVE &&
        !ApiKeyPolicy.canGenerateLiveKey(merchant)
      ) {
        throw new Error("Live keys require KYC approval");
      }

      // enforce max 5 live keys for user-created keys
      if (environment === ApiKeyEnvironment.LIVE) {
        const liveKeys = await db.apiKey.findMany({
          where: {
            merchantId,
            environment,
            isRevoked: false,
            createdBy: "USER",
          },
          orderBy: { createdAt: "asc" },
        });

        if (liveKeys.length >= 5) {
          const oldestKey = liveKeys[0];
          await db.apiKey.update({
            where: { id: oldestKey.id },
            data: { isRevoked: true },
          });
          SecurityLogger.apiKeyRevoked(merchantId, environment);
        }
      }

      return this.createKey({
        merchantId,
        userId,
        name,
        environment,
        createdBy: "USER",
      });
    });
  }

  // ==================== CORE CREATION LOGIC ====================
  private static async createKey({
    merchantId,
    userId,
    name,
    environment,
    createdBy,
  }: {
    merchantId: string;
    userId: string;
    name: string;
    environment: ApiKeyEnvironment;
    createdBy: "SYSTEM" | "USER";
  }) {
    return this.shardRouter.executeScoped(userId, async (db) => {
      // ===== LIMIT USER-CREATED LIVE KEYS =====
      if (environment === ApiKeyEnvironment.LIVE && createdBy === "USER") {
        const liveKeys = await db.apiKey.findMany({
          where: {
            merchantId,
            environment,
            isRevoked: false,
            createdBy: "USER", // only count user-created
          },
          orderBy: { createdAt: "asc" }, // oldest first
        });

        // revoke oldest if exceeding max 4 (new one will be added)
        if (liveKeys.length >= 5) {
          const oldestKey = liveKeys[0];
          await db.apiKey.update({
            where: { id: oldestKey.id },
            data: { isRevoked: true },
          });
          SecurityLogger.apiKeyRevoked(merchantId, environment);
        }
      }

      // ===== GENERATE KEY =====
      const prefix =
        environment === ApiKeyEnvironment.LIVE ? "sk_live" : "sk_test";
      const rawKey = this.generate(prefix);
      const keyHash = this.hash(rawKey);

      await db.apiKey.create({
        data: {
          merchantId,
          name,
          keyHash,
          environment,
          createdBy,
        },
      });

      SecurityLogger.apiKeyCreated(merchantId, environment);

      return {
        apiKey: rawKey,
        name,
        environment,
        message:
          "API key created. Store it securely — it will not be shown again.",
      };
    });
  }

  // ==================== VERIFY API KEY ====================
  static async verify(apiKey: string) {
    if (!ApiKeyPolicy.validateKeyFormat(apiKey)) return null;

    const keyHash = this.hash(apiKey);

    // FIND API KEY IN SHARDED DB (scan all shards)
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const key = await db.apiKey.findFirst({
        where: { keyHash, isRevoked: false },
        include: {
          merchant: {
            select: {
              id: true,
              userId: true,
              businessName: true,
              kycStatus: true,
              isVerified: true,
              isSuspended: true,
              limitedLive: true,
            },
          },
        },
      });

      if (!key) return null;

      return { key, db };
    });

    if (!result) return null;

    const { key, db } = result;
    const merchant = key.merchant;

    // FETCH USER AUTH STATUS FROM GLOBAL DB
    const globalUser = await GlobalPrisma.globalUser.findUnique({
      where: { id: merchant.userId },
      select: {
        email: true,
        isActive: true,
      },
    });

    if (!globalUser || !globalUser.isActive) return null;

    // VERIFY MERCHANT CAN USE THIS KEY
    const mode = EnvironmentResolver.resolve(merchant);

    if (!ApiKeyPolicy.canUseKey(key.environment, merchant)) return null;

    // UPDATE LAST USED TIMESTAMP
    await db.apiKey.update({
      where: { id: key.id },
      data: { lastUsedAt: new Date() },
    });

    return {
      merchantId: merchant.id,
      userId: merchant.userId,
      email: globalUser.email,
      businessName: merchant.businessName,
      mode,
      environment: key.environment,
      keyName: key.name,
    };
  }

  // ==================== REVOKE KEY ====================
  static async revokeKey(userId: string, keyId: string) {
    return this.shardRouter.executeScoped(userId, async (db) => {
      await db.apiKey.update({
        where: { id: keyId },
        data: { isRevoked: true },
      });

      SecurityLogger.apiKeyRevoked(userId);
    });
  }

  // ==================== LIST KEYS ====================
  static async listKeys(userId: string, merchantId: string) {
    return this.shardRouter.executeScoped(userId, async (db) => {
      const keys = await db.apiKey.findMany({
        where: { merchantId },
        select: {
          id: true,
          name: true,
          environment: true,
          createdBy: true,
          isRevoked: true,
          lastUsedAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      });

      return keys.map((k) => ({
        id: k.id,
        name: k.name,
        environment: k.environment,
        createdBy: k.createdBy,
        status: k.isRevoked ? "REVOKED" : "ACTIVE",
        isRevoked: k.isRevoked,
        capabilities: {
          simulation: k.environment === ApiKeyEnvironment.TEST,
          livePayments: k.environment === ApiKeyEnvironment.LIVE,
        },
        createdAt: k.createdAt,
        lastUsedAt: k.lastUsedAt,
      }));
    });
  }
}
