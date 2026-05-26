"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisClient = void 0;
// backend/shared/src/database/redis.ts
const redis_1 = require("redis");
const logger_1 = require("../logger/logger");
const memory_lock_1 = require("./memory-lock");
const crypto_1 = __importDefault(require("crypto"));
class RedisClient {
    constructor(useMemoryFallback = true) {
        this.connected = false;
        this.isConnecting = false;
        this.redisAvailable = false;
        this.useMemoryFallback = true;
        this.useMemoryFallback = useMemoryFallback;
        this.memoryStore = new memory_lock_1.MemoryStore();
        const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
        this.client = (0, redis_1.createClient)({
            url: redisUrl,
            socket: {
                reconnectStrategy: false, // handling reconnection "ourselves"
            },
        });
        // Only log errors during normal operation, not during connection attempts
        this.client.on("error", (err) => {
            if (this.connected) {
                logger_1.Logger.error("Redis error during operation", {
                    message: err.message,
                    code: err.code,
                });
            }
            this.connected = false;
            this.redisAvailable = false;
        });
        this.client.on("connect", () => {
            if (!this.isConnecting) {
                logger_1.Logger.info("Redis reconnected");
            }
        });
        this.client.on("ready", () => {
            this.connected = true;
            this.redisAvailable = true;
            logger_1.Logger.info("Redis is ready");
        });
        this.client.on("end", () => {
            this.connected = false;
            this.redisAvailable = false;
            logger_1.Logger.warn("Redis connection closed");
        });
    }
    async connect(maxRetries = 10, baseDelay = 1000) {
        this.isConnecting = true;
        let attempt = 0;
        while (attempt < maxRetries) {
            try {
                attempt++;
                logger_1.Logger.info(attempt === 1
                    ? "Connecting to Redis..."
                    : `Redis connection attempt ${attempt}/${maxRetries}`);
                await this.client.connect();
                this.connected = true;
                this.redisAvailable = true;
                this.isConnecting = false;
                logger_1.Logger.info("✓ Redis connected successfully");
                return true;
            }
            catch (err) {
                const delay = Math.min(baseDelay * Math.pow(1.5, attempt - 1), 10000);
                logger_1.Logger.warn("Redis connection failed", {
                    attempt,
                    error: err.message,
                });
                if (attempt >= maxRetries) {
                    this.connected = false;
                    this.redisAvailable = false;
                    this.isConnecting = false;
                    if (this.useMemoryFallback) {
                        logger_1.Logger.warn("Redis unavailable — using in-memory fallback");
                    }
                    else {
                        logger_1.Logger.warn("Redis unavailable — continuing in degraded mode");
                    }
                    return false;
                }
                await new Promise((resolve) => setTimeout(resolve, delay));
            }
        }
        return false;
    }
    async disconnect() {
        if (this.connected) {
            try {
                await this.client.quit();
                this.connected = false;
                this.redisAvailable = false;
                logger_1.Logger.info("Redis disconnected gracefully");
            }
            catch (err) {
                logger_1.Logger.warn("Redis disconnect error", { error: err.message });
                await this.client.disconnect();
            }
        }
        if (this.memoryStore) {
            this.memoryStore.destroy();
        }
    }
    // ================== PRIVATE HELPERS ==================
    async ensureConnection() {
        if (!this.redisAvailable || !this.connected) {
            return false;
        }
        try {
            await this.client.ping();
            return true;
        }
        catch (err) {
            this.connected = false;
            this.redisAvailable = false;
            return false;
        }
    }
    isRedisAvailable() {
        return this.connected && this.redisAvailable;
    }
    // ================== SESSIONS ==================
    async setSession(userId, sessionId, data, ttl = 604800) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                const key = `session:${userId}:${sessionId}`;
                await this.client.set(key, JSON.stringify(data), { EX: ttl });
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Failed to set session in Redis, falling back to memory", {
                    userId,
                    sessionId,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            logger_1.Logger.debug("Using memory fallback for setSession", {
                userId,
                sessionId,
            });
            return this.memoryStore.setSession(userId, sessionId, data, ttl);
        }
        return false;
    }
    async getSession(userId, sessionId) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                const key = `session:${userId}:${sessionId}`;
                const data = await this.client.get(key);
                if (data) {
                    return JSON.parse(data);
                }
            }
            catch (err) {
                logger_1.Logger.warn("Failed to get session from Redis, falling back to memory", {
                    userId,
                    sessionId,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            logger_1.Logger.debug("Using memory fallback for getSession", {
                userId,
                sessionId,
            });
            return this.memoryStore.getSession(userId, sessionId);
        }
        return null;
    }
    async deleteSession(userId, sessionId) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                const key = `session:${userId}:${sessionId}`;
                await this.client.del(key);
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Failed to delete session from Redis, falling back to memory", {
                    userId,
                    sessionId,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            return this.memoryStore.deleteSession(userId, sessionId);
        }
        return false;
    }
    async deleteAllSessions(userId) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                const keys = await this.client.keys(`session:${userId}:*`);
                if (keys.length > 0) {
                    await this.client.del(keys);
                    logger_1.Logger.info("Deleted all sessions for user", {
                        userId,
                        count: keys.length,
                    });
                }
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Failed to delete sessions from Redis, falling back to memory", {
                    userId,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            return this.memoryStore.deleteAllSessions(userId);
        }
        return false;
    }
    // ================== CACHING ==================
    async cache(key, data, ttl = 3600) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                await this.client.set(`cache:${key}`, JSON.stringify(data), {
                    EX: ttl,
                });
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Failed to cache in Redis, falling back to memory", {
                    key,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            return this.memoryStore.cache(key, data, ttl);
        }
        return false;
    }
    async getCache(key) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                const data = await this.client.get(`cache:${key}`);
                if (data) {
                    return JSON.parse(data);
                }
            }
            catch (err) {
                logger_1.Logger.warn("Failed to get cache from Redis, falling back to memory", {
                    key,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            return this.memoryStore.getCache(key);
        }
        return null;
    }
    async invalidateCache(pattern) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                const keys = await this.client.keys(`cache:${pattern}`);
                if (keys.length > 0) {
                    await this.client.del(keys);
                    logger_1.Logger.info("Cache invalidated in Redis", {
                        pattern,
                        count: keys.length,
                    });
                }
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Failed to invalidate cache in Redis, falling back to memory", {
                    pattern,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            return this.memoryStore.invalidateCache(pattern);
        }
        return false;
    }
    // ================== DISTRIBUTED LOCK ==================
    async acquireLock(resource, ttl = 30) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                const lockKey = `lock:${resource}`;
                const lockValue = crypto_1.default.randomUUID();
                const result = await this.client.set(lockKey, lockValue, {
                    NX: true,
                    EX: ttl,
                });
                if (result === "OK") {
                    return lockValue;
                }
                return null;
            }
            catch (err) {
                logger_1.Logger.warn("Failed to acquire lock in Redis, falling back to memory", {
                    resource,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            logger_1.Logger.debug("Using memory fallback for acquireLock", { resource });
            return this.memoryStore.acquireLock(resource, ttl);
        }
        return null;
    }
    async releaseLock(resource, lockValue) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                const script = `
          if redis.call("get", KEYS[1]) == ARGV[1] then
            return redis.call("del", KEYS[1])
          else
            return 0
          end
        `;
                const result = await this.client.eval(script, {
                    keys: [`lock:${resource}`],
                    arguments: [lockValue],
                });
                return result === 1;
            }
            catch (err) {
                logger_1.Logger.warn("Failed to release lock in Redis, falling back to memory", {
                    resource,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            return this.memoryStore.releaseLock(resource, lockValue);
        }
        return false;
    }
    // ================== RATE LIMITING ==================
    async checkRateLimit(key, limit, window) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                const script = `
          local current = redis.call("incr", KEYS[1])
          if current == 1 then
            redis.call("expire", KEYS[1], ARGV[1])
          end
          return current
        `;
                const result = await this.client.eval(script, {
                    keys: [key],
                    arguments: [window.toString()],
                });
                return result <= limit;
            }
            catch (err) {
                logger_1.Logger.warn("Rate limit check failed in Redis, falling back to memory", {
                    key,
                    error: err.message,
                });
            }
        }
        // Fallback to memory
        if (this.useMemoryFallback) {
            return this.memoryStore.checkRateLimit(key, limit, window);
        }
        // Fail open if all else fails
        return true;
    }
    // ================== SET OPERATIONS ==================
    async sadd(key, value) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                await this.client.sAdd(key, value);
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Redis SADD failed, falling back to memory", {
                    key,
                    value,
                    error: err.message,
                });
            }
        }
        if (this.useMemoryFallback) {
            return this.memoryStore.sadd(key, value);
        }
        return false;
    }
    async srem(key, value) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                await this.client.sRem(key, value);
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Redis SREM failed, falling back to memory", {
                    key,
                    value,
                    error: err.message,
                });
            }
        }
        if (this.useMemoryFallback) {
            return this.memoryStore.srem(key, value);
        }
        return false;
    }
    async smembers(key) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                return await this.client.sMembers(key);
            }
            catch (err) {
                logger_1.Logger.warn("Redis SMEMBERS failed, falling back to memory", {
                    key,
                    error: err.message,
                });
            }
        }
        if (this.useMemoryFallback) {
            return this.memoryStore.smembers(key);
        }
        return [];
    }
    // ================== COUNTERS ==================
    async incr(key) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                return await this.client.incr(key);
            }
            catch (err) {
                logger_1.Logger.warn("Redis INCR failed, falling back to memory", {
                    key,
                    error: err.message,
                });
            }
        }
        if (this.useMemoryFallback) {
            return this.memoryStore.incr(key);
        }
        return 0;
    }
    async expire(key, ttl) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                await this.client.expire(key, ttl);
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Redis EXPIRE failed, falling back to memory", {
                    key,
                    ttl,
                    error: err.message,
                });
            }
        }
        if (this.useMemoryFallback) {
            return this.memoryStore.expire(key, ttl);
        }
        return false;
    }
    async set(key, value, ttl) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                if (ttl) {
                    await this.client.set(key, value, { EX: ttl });
                }
                else {
                    await this.client.set(key, value);
                }
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Redis SET failed, falling back to memory", {
                    key,
                    error: err.message,
                });
            }
        }
        if (this.useMemoryFallback) {
            return this.memoryStore.set(key, value, ttl);
        }
        return false;
    }
    async get(key) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                return await this.client.get(key);
            }
            catch (err) {
                logger_1.Logger.warn("Redis GET failed, falling back to memory", {
                    key,
                    error: err.message,
                });
            }
        }
        if (this.useMemoryFallback) {
            return this.memoryStore.get(key);
        }
        return null;
    }
    async del(key) {
        if (this.isRedisAvailable() && (await this.ensureConnection())) {
            try {
                await this.client.del(key);
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Redis DEL failed, falling back to memory", {
                    key,
                    error: err.message,
                });
            }
        }
        if (this.useMemoryFallback) {
            return this.memoryStore.del(key);
        }
        return false;
    }
    // ================== HEALTH CHECK ==================
    async isHealthy() {
        if (this.isRedisAvailable()) {
            try {
                await this.client.ping();
                return true;
            }
            catch (err) {
                logger_1.Logger.warn("Redis health check failed", { error: err.message });
            }
        }
        // Memory fallback is always healthy
        return this.useMemoryFallback;
    }
    // ================== CONNECTION STATUS ==================
    isConnected() {
        return this.connected && this.redisAvailable;
    }
    isUsingMemoryFallback() {
        return this.useMemoryFallback && !this.isConnected();
    }
    getMemoryStats() {
        return this.memoryStore.getStats();
    }
    getConnectionStatus() {
        return {
            connected: this.connected,
            isConnecting: this.isConnecting,
            redisAvailable: this.redisAvailable,
            usingMemoryFallback: this.useMemoryFallback && !this.isConnected(),
            url: process.env.REDIS_URL || "redis://localhost:6379",
        };
    }
}
exports.RedisClient = RedisClient;
