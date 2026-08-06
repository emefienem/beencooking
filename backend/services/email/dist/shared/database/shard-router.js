"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ShardRouter = void 0;
// backend/shared/src/database/shard-router.ts
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../generated/prisma");
const prisma_shard_1 = require("./prisma-shard");
const logger_1 = require("../logger/logger");
class ShardRouter {
    constructor() {
        this.SHARDING_ENABLED = process.env.SHARDING_ENABLED === "true";
        this.SHARD_COUNT = 4;
        this.shards = new Map();
        if (this.SHARDING_ENABLED)
            this.initializeShards();
        else
            this.initializeSingleDatabase();
    }
    initializeSingleDatabase() {
        const url = process.env.DEFAULT_DATABASE_URL;
        if (!url) {
            throw new Error("DEFAULT_DATABASE_URL not configured");
        }
        this.defaultClient = new prisma_1.PrismaClient({
            datasources: { db: { url } },
            log: ["error", "warn"],
        });
        logger_1.Logger.info("ShardRouter initialized in SINGLE_DB mode");
    }
    initializeShards() {
        for (let i = 0; i < this.SHARD_COUNT; i++) {
            const shardUrl = process.env[`DATABASE_SHARD_${i}_URL`];
            if (!shardUrl) {
                throw new Error(`DATABASE_SHARD_${i}_URL not configured`);
            }
            const client = (0, prisma_shard_1.getPrismaShard)(i, shardUrl);
            this.shards.set(i, client);
            logger_1.Logger.info(`Shard ${i} initialized`);
        }
    }
    getShardIndex(entityId) {
        const hash = crypto_1.default.createHash("md5").update(entityId).digest();
        return hash.readUInt32BE(0) % this.SHARD_COUNT;
    }
    getClient(entityId) {
        if (!this.SHARDING_ENABLED) {
            return this.defaultClient;
        }
        if (!entityId) {
            throw new Error("entityId required when sharding is enabled");
        }
        const index = this.getShardIndex(entityId);
        const shard = this.shards.get(index);
        if (!shard) {
            throw new Error(`Shard ${index} not found`);
        }
        return shard;
    }
    async execute(
    // operation: (db: PrismaClient) => Promise<T>,
    operation, entityId) {
        const db = this.getClient(entityId);
        try {
            return await operation(db);
        }
        catch (error) {
            logger_1.Logger.error("Database operation failed", {
                entityId,
                shardingEnabled: this.SHARDING_ENABLED,
                error,
            });
            throw error;
        }
    }
    async executeScoped(entityId, 
    // operation: (db: PrismaClient) => Promise<T>
    operation) {
        return this.execute(operation, entityId);
    }
    // execute without routing (global lookup, admin ops)
    async executeGlobal(
    // operation: (db: PrismaClient) => Promise<T | null>
    operation) {
        if (!this.SHARDING_ENABLED) {
            return operation(this.defaultClient);
        }
        for (const db of this.shards.values()) {
            try {
                const result = await operation(db);
                if (result)
                    return result;
            }
            catch {
                continue;
            }
        }
        return null;
    }
    async executeAcrossShards(operation) {
        if (!this.SHARDING_ENABLED) {
            return [await operation(this.defaultClient)];
        }
        return Promise.all(Array.from(this.shards.values()).map((db) => operation(db)));
    }
    async executeAcrossShardsSettled(operation) {
        if (!this.SHARDING_ENABLED) {
            return {
                results: [await operation(this.defaultClient)],
                failedShards: 0,
            };
        }
        const results = await Promise.allSettled(Array.from(this.shards.values()).map((db) => operation(db)));
        const successful = [];
        let failedShards = 0;
        for (const result of results) {
            if (result.status === "fulfilled") {
                successful.push(result.value);
            }
            else {
                failedShards++;
                logger_1.Logger.error("Shard operation failed", {
                    error: result.reason,
                });
            }
        }
        return {
            results: successful,
            failedShards,
        };
    }
    getShardCount() {
        if (!this.SHARDING_ENABLED) {
            return 1; // Single database mode
        }
        return this.SHARD_COUNT;
    }
    getShardClient(index) {
        if (!this.SHARDING_ENABLED) {
            return this.defaultClient;
        }
        return this.shards.get(index) || null;
    }
    getAllShardClients() {
        if (!this.SHARDING_ENABLED) {
            return [this.defaultClient];
        }
        return Array.from(this.shards.values());
    }
    getDefaultClient() {
        if (!this.SHARDING_ENABLED) {
            return this.defaultClient;
        }
        // In sharded mode, return the first shard or handle appropriately
        return this.shards.values().next().value || this.defaultClient;
    }
    // Only call on graceful shutdown
    async disconnectAll() {
        if (this.SHARDING_ENABLED) {
            await Promise.all([...this.shards.values()].map((c) => c.$disconnect()));
        }
        else {
            await this.defaultClient.$disconnect();
        }
        logger_1.Logger.info("All database connections closed");
    }
}
exports.ShardRouter = ShardRouter;
