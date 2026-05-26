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
        this.redisAvailable = false;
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
                    logger_1.Logger.warn("Redis unavailable — continuing in degraded mode");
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
    // ================== SESSIONS ==================
    async setSession(userId, sessionId, data, ttl = 604800) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Session not stored - Redis unavailable", {
                userId,
                sessionId,
            });
            return false;
        }
        try {
            const key = `session:${userId}:${sessionId}`;
            await this.client.set(key, JSON.stringify(data), { EX: ttl });
            return true;
        }
        catch (err) {
            logger_1.Logger.warn("Failed to set session - continuing without Redis", {
                userId,
                sessionId,
                error: err.message,
            });
            return false;
        }
    }
    async getSession(userId, sessionId) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Session not retrieved - Redis unavailable", {
                userId,
                sessionId,
            });
            return null;
        }
        try {
            const key = `session:${userId}:${sessionId}`;
            const data = await this.client.get(key);
            return data ? JSON.parse(data) : null;
        }
        catch (err) {
            logger_1.Logger.warn("Failed to get session", {
                userId,
                sessionId,
                error: err.message,
            });
            return null;
        }
    }
    async deleteSession(userId, sessionId) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Session not deleted - Redis unavailable", {
                userId,
                sessionId,
            });
            return false;
        }
        try {
            const key = `session:${userId}:${sessionId}`;
            await this.client.del(key);
            return true;
        }
        catch (err) {
            logger_1.Logger.warn("Failed to delete session", {
                userId,
                sessionId,
                error: err.message,
            });
            return false;
        }
    }
    async deleteAllSessions(userId) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Sessions not deleted - Redis unavailable", { userId });
            return false;
        }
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
            logger_1.Logger.warn("Failed to delete all sessions", {
                userId,
                error: err.message,
            });
            return false;
        }
    }
    // ================== CACHING ==================
    async cache(key, data, ttl = 3600) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Cache not stored - Redis unavailable", { key });
            return false;
        }
        try {
            await this.client.set(`cache:${key}`, JSON.stringify(data), { EX: ttl });
            return true;
        }
        catch (err) {
            logger_1.Logger.warn("Failed to cache data", { key, error: err.message });
            return false;
        }
    }
    async getCache(key) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Cache not retrieved - Redis unavailable", { key });
            return null;
        }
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
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Cache not invalidated - Redis unavailable", { pattern });
            return false;
        }
        try {
            const keys = await this.client.keys(`cache:${pattern}`);
            if (keys.length > 0) {
                await this.client.del(keys);
                logger_1.Logger.info("Cache invalidated", { pattern, count: keys.length });
            }
            return true;
        }
        catch (err) {
            logger_1.Logger.warn("Failed to invalidate cache", {
                pattern,
                error: err.message,
            });
            return false;
        }
    }
    // ================== DISTRIBUTED LOCK ==================
    async acquireLock(resource, ttl = 30) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Lock not acquired - Redis unavailable", { resource });
            return null;
        }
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
            logger_1.Logger.warn("Failed to acquire lock", {
                resource,
                error: err.message,
            });
            return null;
        }
    }
    async releaseLock(resource, lockValue) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Lock not released - Redis unavailable", { resource });
            return false;
        }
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
            logger_1.Logger.warn("Failed to release lock", {
                resource,
                error: err.message,
            });
            return false;
        }
    }
    // ================== RATE LIMITING ==================
    async checkRateLimit(key, limit, window) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("Rate limit check skipped - Redis unavailable", { key });
            return true; // Fail open - allow the request
        }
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
            logger_1.Logger.warn("Rate limit check failed - allowing request", {
                key,
                error: err.message,
            });
            return true; // Fail open - don't block users
        }
    }
    // ================== SET OPERATIONS ==================
    async sadd(key, value) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("SADD skipped - Redis unavailable", { key, value });
            return false;
        }
        try {
            await this.client.sAdd(key, value);
            return true;
        }
        catch (err) {
            logger_1.Logger.warn("Redis SADD failed", { key, value, error: err.message });
            return false;
        }
    }
    async srem(key, value) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("SREM skipped - Redis unavailable", { key, value });
            return false;
        }
        try {
            await this.client.sRem(key, value);
            return true;
        }
        catch (err) {
            logger_1.Logger.warn("Redis SREM failed", { key, value, error: err.message });
            return false;
        }
    }
    async smembers(key) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("SMEMBERS skipped - Redis unavailable", { key });
            return [];
        }
        try {
            return await this.client.sMembers(key);
        }
        catch (err) {
            logger_1.Logger.warn("Redis SMEMBERS failed", { key, error: err.message });
            return [];
        }
    }
    // ================== COUNTERS ==================
    async incr(key) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("INCR skipped - Redis unavailable", { key });
            return 0;
        }
        try {
            return await this.client.incr(key);
        }
        catch (err) {
            logger_1.Logger.warn("Redis INCR failed", { key, error: err.message });
            return 0;
        }
    }
    async expire(key, ttl) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("EXPIRE skipped - Redis unavailable", { key });
            return false;
        }
        try {
            await this.client.expire(key, ttl);
            return true;
        }
        catch (err) {
            logger_1.Logger.warn("Redis EXPIRE failed", { key, ttl, error: err.message });
            return false;
        }
    }
    async set(key, value, ttl) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("SET skipped - Redis unavailable", { key });
            return false;
        }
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
            logger_1.Logger.warn("Redis SET failed", { key, error: err.message });
            return false;
        }
    }
    async get(key) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("GET skipped - Redis unavailable", { key });
            return null;
        }
        try {
            return await this.client.get(key);
        }
        catch (err) {
            logger_1.Logger.warn("Redis GET failed", { key, error: err.message });
            return null;
        }
    }
    async del(key) {
        if (!(await this.ensureConnection())) {
            logger_1.Logger.debug("DEL skipped - Redis unavailable", { key });
            return false;
        }
        try {
            await this.client.del(key);
            return true;
        }
        catch (err) {
            logger_1.Logger.warn("Redis DEL failed", { key, error: err.message });
            return false;
        }
    }
    // ================== HEALTH CHECK ==================
    async isHealthy() {
        if (!this.connected || !this.redisAvailable) {
            return false;
        }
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
        return this.connected && this.redisAvailable;
    }
    getConnectionStatus() {
        return {
            connected: this.connected,
            isConnecting: this.isConnecting,
            redisAvailable: this.redisAvailable,
            url: process.env.REDIS_URL || "redis://localhost:6379",
        };
    }
}
exports.RedisClient = RedisClient;
