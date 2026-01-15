"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisClient = void 0;
// backend/shared/src/database/redis.ts
const redis_1 = require("redis");
const logger_1 = require("../logger/logger");
const crypto_1 = __importDefault(require("crypto"));
class RedisClient {
    constructor() {
        this.connected = false;
        this.isConnecting = false;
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
        });
        this.client.on("connect", () => {
            if (!this.isConnecting) {
                logger_1.Logger.info("Redis reconnected");
            }
        });
        this.client.on("ready", () => {
            this.connected = true;
        });
        this.client.on("end", () => {
            this.connected = false;
            logger_1.Logger.warn("Redis connection closed");
        });
    }
    async connect(maxRetries = 10, baseDelay = 1000 // ms
    ) {
        this.isConnecting = true;
        let attempt = 0;
        let lastError = null;
        while (attempt < maxRetries) {
            try {
                attempt++;
                if (attempt === 1) {
                    logger_1.Logger.info("Connecting to Redis...");
                }
                else {
                    logger_1.Logger.info(`Redis connection attempt ${attempt}/${maxRetries}`);
                }
                await this.client.connect();
                this.connected = true;
                this.isConnecting = false;
                logger_1.Logger.info("✓ Redis connected successfully");
                return;
            }
            catch (err) {
                lastError = err;
                const delay = Math.min(baseDelay * Math.pow(1.5, attempt - 1), 10000); // exponential backoff with cap
                if (attempt >= maxRetries) {
                    this.isConnecting = false;
                    logger_1.Logger.error("✗ Redis connection failed after maximum retries", {
                        attempts: maxRetries,
                        lastError: err.message,
                        url: process.env.REDIS_URL || "redis://localhost:6379",
                    });
                    throw new Error(`Failed to connect to Redis: ${err.message}`);
                }
                logger_1.Logger.warn(`Redis connection failed, retrying in ${delay}ms...`, {
                    attempt,
                    error: err.message,
                });
                await new Promise((resolve) => setTimeout(resolve, delay));
            }
        }
    }
    async disconnect() {
        if (this.connected) {
            try {
                await this.client.quit();
                this.connected = false;
                logger_1.Logger.info("Redis disconnected gracefully");
            }
            catch (err) {
                logger_1.Logger.warn("Redis disconnect error", { error: err.message });
                await this.client.disconnect();
            }
        }
    }
    async set(key, value, ttl) {
        try {
            if (ttl) {
                await this.client.set(key, value, { EX: ttl });
            }
            else {
                await this.client.set(key, value);
            }
        }
        catch (err) {
            logger_1.Logger.error("Redis SET failed", { key, error: err.message });
            throw err;
        }
    }
    async get(key) {
        try {
            return await this.client.get(key);
        }
        catch (err) {
            logger_1.Logger.error("Redis GET failed", { key, error: err.message });
            throw err;
        }
    }
    async del(key) {
        try {
            await this.client.del(key);
        }
        catch (err) {
            logger_1.Logger.error("Redis DEL failed", { key, error: err.message });
            throw err;
        }
    }
    // ================== SESSIONS ==================
    async setSession(userId, sessionId, data, ttl = 604800) {
        try {
            const key = `session:${userId}:${sessionId}`;
            await this.client.set(key, JSON.stringify(data), { EX: ttl });
        }
        catch (err) {
            logger_1.Logger.error("Failed to set session", {
                userId,
                sessionId,
                error: err.message,
            });
            throw err;
        }
    }
    async getSession(userId, sessionId) {
        try {
            const key = `session:${userId}:${sessionId}`;
            const data = await this.client.get(key);
            return data ? JSON.parse(data) : null;
        }
        catch (err) {
            logger_1.Logger.error("Failed to get session", {
                userId,
                sessionId,
                error: err.message,
            });
            return null;
        }
    }
    async deleteSession(userId, sessionId) {
        try {
            const key = `session:${userId}:${sessionId}`;
            await this.client.del(key);
        }
        catch (err) {
            logger_1.Logger.warn("Failed to delete session", {
                userId,
                sessionId,
                error: err.message,
            });
            // Don't throw, session deletion is not critical
        }
    }
    async deleteAllSessions(userId) {
        try {
            const keys = await this.client.keys(`session:${userId}:*`);
            if (keys.length > 0) {
                await this.client.del(keys);
                logger_1.Logger.info("Deleted all sessions for user", {
                    userId,
                    count: keys.length,
                });
            }
        }
        catch (err) {
            logger_1.Logger.warn("Failed to delete all sessions", {
                userId,
                error: err.message,
            });
        }
    }
    // ================== CACHING ==================
    async cache(key, data, ttl = 3600) {
        try {
            await this.client.set(`cache:${key}`, JSON.stringify(data), { EX: ttl });
        }
        catch (err) {
            logger_1.Logger.error("Failed to cache data", { key, error: err.message });
            throw err;
        }
    }
    async getCache(key) {
        try {
            const data = await this.client.get(`cache:${key}`);
            return data ? JSON.parse(data) : null;
        }
        catch (err) {
            logger_1.Logger.warn("Failed to get cache", { key, error: err.message });
            return null;
        }
    }
    async invalidateCache(pattern) {
        try {
            const keys = await this.client.keys(`cache:${pattern}`);
            if (keys.length > 0) {
                await this.client.del(keys);
                logger_1.Logger.info("Cache invalidated", { pattern, count: keys.length });
            }
        }
        catch (err) {
            logger_1.Logger.warn("Failed to invalidate cache", {
                pattern,
                error: err.message,
            });
        }
    }
    // ================== DISTRIBUTED LOCK ==================
    async acquireLock(resource, ttl = 30) {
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
            logger_1.Logger.error("Failed to acquire lock", {
                resource,
                error: err.message,
            });
            return null;
        }
    }
    async releaseLock(resource, lockValue) {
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
            logger_1.Logger.error("Failed to release lock", {
                resource,
                error: err.message,
            });
            return false;
        }
    }
    // ================== RATE LIMITING ==================
    async checkRateLimit(key, limit, window) {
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
            logger_1.Logger.error("Rate limit check failed", {
                key,
                error: err.message,
            });
            // Fail open - allow the request if Redis is down
            return true;
        }
    }
    // ================== SET OPERATIONS ==================
    async sadd(key, value) {
        try {
            await this.client.sAdd(key, value);
        }
        catch (err) {
            logger_1.Logger.error("Redis SADD failed", { key, value, error: err.message });
            throw err;
        }
    }
    async srem(key, value) {
        try {
            await this.client.sRem(key, value);
        }
        catch (err) {
            logger_1.Logger.error("Redis SREM failed", { key, value, error: err.message });
            throw err;
        }
    }
    async smembers(key) {
        try {
            return await this.client.sMembers(key);
        }
        catch (err) {
            logger_1.Logger.error("Redis SMEMBERS failed", { key, error: err.message });
            throw err;
        }
    }
    // ================== COUNTERS ==================
    async incr(key) {
        try {
            return await this.client.incr(key);
        }
        catch (err) {
            logger_1.Logger.error("Redis INCR failed", { key, error: err.message });
            throw err;
        }
    }
    async expire(key, ttl) {
        try {
            await this.client.expire(key, ttl);
        }
        catch (err) {
            logger_1.Logger.error("Redis EXPIRE failed", { key, ttl, error: err.message });
            throw err;
        }
    }
    // ================== HEALTH CHECK ==================
    async isHealthy() {
        try {
            await this.client.ping();
            return true;
        }
        catch (err) {
            logger_1.Logger.warn("Redis health check failed", { error: err.message });
            return false;
        }
    }
    // ================== CONNECTION STATUS ==================
    isConnected() {
        return this.connected;
    }
    getConnectionStatus() {
        return {
            connected: this.connected,
            isConnecting: this.isConnecting,
            url: process.env.REDIS_URL || "redis://localhost:6379",
        };
    }
}
exports.RedisClient = RedisClient;
