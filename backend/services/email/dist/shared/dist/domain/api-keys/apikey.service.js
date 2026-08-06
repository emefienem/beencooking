"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiKeyService = void 0;
// backend/services/merchant/src/service/apikey.service.ts
const crypto_1 = __importDefault(require("crypto"));
const shard_router_1 = require("../../database/shard-router");
const logger_1 = require("../../logger/logger");
const api_key_policy_1 = require("../../domain/api-keys/api.key.policy");
const environment_resolver_1 = require("../../domain/environment/environment.resolver");
const prisma_1 = require("../../generated/prisma");
const global_prisma_1 = require("../../database/global-prisma");
class ApiKeyService {
    // ==================== INTERNAL HELPERS ====================
    static generate(prefix) {
        return `${prefix}_${crypto_1.default.randomBytes(32).toString("hex")}`;
    }
    static hash(key) {
        return crypto_1.default.createHash("sha256").update(key).digest("hex");
    }
    // ==================== AUTO-GENERATE TEST KEY ====================
    static async generateTestKey(merchantId, userId) {
        const key = await this.createKey({
            merchantId,
            userId,
            name: "Default Test Key",
            environment: prisma_1.ApiKeyEnvironment.TEST,
            createdBy: "SYSTEM",
        });
        logger_1.AuditLogger.audit("api_key.test.created", {
            actor: "system",
            actorType: "SYSTEM",
            merchantId,
            environment: "TEST",
            name: key.name,
        });
    }
    // ==================== AUTO-GENERATE LIVE KEY ====================
    static async generateLiveKey(merchantId, userId) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
            });
            if (!merchant)
                throw new Error("Merchant not found");
            if (!api_key_policy_1.ApiKeyPolicy.canGenerateLiveKey(merchant)) {
                const mode = environment_resolver_1.EnvironmentResolver.resolve(merchant);
                throw new Error(`Cannot generate live key in ${mode} mode`);
            }
            const key = await this.createKey({
                merchantId,
                userId,
                name: "Default Live Key",
                environment: prisma_1.ApiKeyEnvironment.LIVE,
                createdBy: "SYSTEM",
            });
            logger_1.AuditLogger.audit("api_key.live.created", {
                actor: "system",
                actorType: "SYSTEM",
                merchantId,
                environment: "LIVE",
                keyName: key.name,
            });
            return key;
        });
    }
    // ==================== USER-CREATED KEY ====================
    static async createUserKey(merchantId, userId, name, environment) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
            });
            if (!merchant)
                throw new Error("Merchant not found");
            if (environment === prisma_1.ApiKeyEnvironment.LIVE &&
                !api_key_policy_1.ApiKeyPolicy.canGenerateLiveKey(merchant)) {
                throw new Error("Live keys require KYC approval");
            }
            // enforce max 5 live keys for user-created keys
            if (environment === prisma_1.ApiKeyEnvironment.LIVE) {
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
                    logger_1.AuditLogger.audit("api_key.revoked.auto", {
                        actor: userId,
                        actorType: "USER",
                        merchantId,
                        environment,
                        reason: "max_live_keys_exceeded",
                        revokedKeyId: oldestKey.id,
                    });
                    logger_1.SecurityLogger.apiKeyRevoked(merchantId, environment);
                }
            }
            const key = this.createKey({
                merchantId,
                userId,
                name,
                environment,
                createdBy: "USER",
            });
            logger_1.AuditLogger.audit("api_key.created", {
                actor: userId,
                actorType: "USER",
                merchantId,
                environment,
                keyName: name,
            });
            return key;
        });
    }
    // ==================== CORE CREATION LOGIC ====================
    static async createKey({ merchantId, userId, name, environment, createdBy, }) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            // ===== LIMIT USER-CREATED LIVE KEYS =====
            if (environment === prisma_1.ApiKeyEnvironment.LIVE && createdBy === "USER") {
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
                    logger_1.SecurityLogger.apiKeyRevoked(merchantId, environment);
                }
            }
            // ===== GENERATE KEY =====
            const prefix = environment === prisma_1.ApiKeyEnvironment.LIVE ? "sk_live" : "sk_test";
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
            logger_1.AuditLogger.audit("api_key.persisted", {
                actor: createdBy === "SYSTEM" ? "system" : userId,
                actorType: createdBy,
                merchantId,
                environment,
                keyName: name,
            });
            logger_1.SecurityLogger.apiKeyCreated(merchantId, environment);
            return {
                apiKey: rawKey,
                name,
                environment,
                message: "API key created. Store it securely — it will not be shown again.",
            };
        });
    }
    // ==================== VERIFY API KEY ====================
    static async verify(apiKey) {
        if (!api_key_policy_1.ApiKeyPolicy.validateKeyFormat(apiKey))
            return null;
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
            if (!key) {
                logger_1.AuditLogger.audit("api_key.invalid_attempt", {
                    actor: "unknown",
                    actorType: "UNKNOWN",
                    keyHashPrefix: keyHash.slice(0, 8),
                });
                return null;
            }
            return { key, db };
        });
        if (!result)
            return null;
        const { key, db } = result;
        const merchant = key.merchant;
        // FETCH USER AUTH STATUS FROM GLOBAL DB
        const globalUser = await global_prisma_1.GlobalPrisma.globalUser.findUnique({
            where: { id: merchant.userId },
            select: {
                email: true,
                isActive: true,
            },
        });
        if (!globalUser || !globalUser.isActive)
            return null;
        // VERIFY MERCHANT CAN USE THIS KEY
        const mode = environment_resolver_1.EnvironmentResolver.resolve(merchant);
        if (!api_key_policy_1.ApiKeyPolicy.canUseKey(key.environment, merchant))
            return null;
        // UPDATE LAST USED TIMESTAMP
        await db.apiKey.update({
            where: { id: key.id },
            data: { lastUsedAt: new Date() },
        });
        logger_1.AuditLogger.audit("api_key.used", {
            actor: merchant.userId,
            actorType: "MERCHANT",
            merchantId: merchant.id,
            environment: key.environment,
            keyName: key.name,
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
    static async revokeKey(userId, keyId) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            await db.apiKey.update({
                where: { id: keyId },
                data: { isRevoked: true },
            });
            logger_1.AuditLogger.audit("api_key.revoked.manual", {
                actor: userId,
                actorType: "USER",
                keyId,
            });
            logger_1.SecurityLogger.apiKeyRevoked(userId);
        });
    }
    // ==================== LIST KEYS ====================
    static async listKeys(userId, merchantId) {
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
                    simulation: k.environment === prisma_1.ApiKeyEnvironment.TEST,
                    livePayments: k.environment === prisma_1.ApiKeyEnvironment.LIVE,
                },
                createdAt: k.createdAt,
                lastUsedAt: k.lastUsedAt,
            }));
        });
    }
    // ==================== BULK REVOKE (COMPLIANCE ACTIONS) ====================
    static async revokeAllKeys(merchantId, userId, reason) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const result = await db.apiKey.updateMany({
                where: {
                    merchantId,
                    isRevoked: false,
                },
                data: {
                    isRevoked: true,
                },
            });
            logger_1.AuditLogger.audit("api_key.revoked.bulk", {
                actor: "system",
                actorType: "SYSTEM",
                merchantId,
                reason,
                count: result.count,
            });
            return result.count;
        });
    }
    static async revokeLiveKeys(merchantId, userId, reason) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const result = await db.apiKey.updateMany({
                where: {
                    merchantId,
                    environment: prisma_1.ApiKeyEnvironment.LIVE,
                    isRevoked: false,
                },
                data: { isRevoked: true },
            });
            if (result.count > 0) {
                logger_1.SecurityLogger.apiKeyRevoked(merchantId, prisma_1.ApiKeyEnvironment.LIVE);
                logger_1.AuditLogger.audit("api_key.revoked.bulk", {
                    actor: "system",
                    actorType: "SYSTEM",
                    merchantId,
                    environment: prisma_1.ApiKeyEnvironment.LIVE,
                    reason,
                    count: result.count,
                });
            }
            return result.count;
        });
    }
}
exports.ApiKeyService = ApiKeyService;
ApiKeyService.shardRouter = new shard_router_1.ShardRouter();
