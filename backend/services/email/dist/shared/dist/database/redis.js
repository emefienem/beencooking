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
const COMMAND_TIMEOUT_MS = 1000; // hard ceiling per redis op
const BREAKER_FAILURE_THRESHOLD = 3; // trip breaker after N consecutive failures
const BREAKER_COOLDOWN_MS = 10_000; // stop trying redis for this long once tripped
class RedisClient {
    constructor(useMemoryFallback = true) {
        this.connected = false;
        this.isConnecting = false;
        this.redisAvailable = false;
        this.useMemoryFallback = true;
        // circuit breaker state
        this.consecutiveFailures = 0;
        this.breakerOpenUntil = 0;
        this.useMemoryFallback = useMemoryFallback;
        this.memoryStore = new memory_lock_1.MemoryStore();
        const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
        this.client = (0, redis_1.createClient)({
            url: redisUrl,
            socket: {
                reconnectStrategy: false,
                connectTimeout: 3000, // don't let initial connect hang forever either
            },
        });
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
            if (!this.isConnecting)
                logger_1.Logger.info("Redis reconnected");
        });
        this.client.on("ready", () => {
            this.connected = true;
            this.redisAvailable = true;
            this.consecutiveFailures = 0;
            this.breakerOpenUntil = 0;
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
                logger_1.Logger.warn("Redis connection failed", { attempt, error: err.message });
                if (attempt >= maxRetries) {
                    this.connected = false;
                    this.redisAvailable = false;
                    this.isConnecting = false;
                    logger_1.Logger.warn(this.useMemoryFallback
                        ? "Redis unavailable — using in-memory fallback"
                        : "Redis unavailable — continuing in degraded mode");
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
        if (this.memoryStore)
            this.memoryStore.destroy();
    }
    // ================== CORE: fast-fail wrapper + circuit breaker ==================
    /** Is it even worth trying Redis right now? */
    canAttemptRedis() {
        if (!this.connected || !this.redisAvailable)
            return false;
        if (Date.now() < this.breakerOpenUntil)
            return false; // breaker tripped, cooling down
        return true;
    }
    recordSuccess() {
        this.consecutiveFailures = 0;
    }
    recordFailure() {
        if (Date.now() < this.breakerOpenUntil) {
            return;
        }
        this.consecutiveFailures++;
        if (this.consecutiveFailures >= BREAKER_FAILURE_THRESHOLD) {
            this.breakerOpenUntil = Date.now() + BREAKER_COOLDOWN_MS;
            logger_1.Logger.warn("Redis circuit breaker tripped — pausing redis attempts", {
                cooldownMs: BREAKER_COOLDOWN_MS,
                consecutiveFailures: this.consecutiveFailures,
            });
        }
    }
    /**
     * Runs a redis operation with a hard timeout. No ping-before-command —
     * the command itself is the health check. On timeout or error, records
     * a breaker failure and rejects so callers fall back to memory.
     */
    async withRedis(op) {
        if (!this.canAttemptRedis()) {
            throw new Error("redis-unavailable");
        }
        let timer;
        const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("redis-timeout")), COMMAND_TIMEOUT_MS);
        });
        try {
            const result = await Promise.race([op(), timeout]);
            clearTimeout(timer);
            this.recordSuccess();
            return result;
        }
        catch (err) {
            clearTimeout(timer);
            this.recordFailure();
            logger_1.Logger.warn("Redis operation failed", {
                error: err.message,
                breakerOpen: Date.now() < this.breakerOpenUntil,
                consecutiveFailures: this.consecutiveFailures,
            });
            throw err;
        }
    }
    // ================== SESSIONS ==================
    async setSession(userId, sessionId, data, ttl = 604800) {
        try {
            await this.withRedis(() => this.client.set(`session:${userId}:${sessionId}`, JSON.stringify(data), {
                EX: ttl,
            }));
            return true;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.setSession(userId, sessionId, data, ttl)
                : false;
        }
    }
    async getSession(userId, sessionId) {
        try {
            const data = await this.withRedis(() => this.client.get(`session:${userId}:${sessionId}`));
            return data ? JSON.parse(data) : null;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.getSession(userId, sessionId)
                : null;
        }
    }
    async deleteSession(userId, sessionId) {
        try {
            await this.withRedis(() => this.client.del(`session:${userId}:${sessionId}`));
            return true;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.deleteSession(userId, sessionId)
                : false;
        }
    }
    async deleteAllSessions(userId) {
        try {
            await this.withRedis(async () => {
                const keys = await this.client.keys(`session:${userId}:*`);
                if (keys.length > 0)
                    await this.client.del(keys);
            });
            return true;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.deleteAllSessions(userId)
                : false;
        }
    }
    // ================== CACHING ==================
    async cache(key, data, ttl = 3600) {
        try {
            await this.withRedis(() => this.client.set(`cache:${key}`, JSON.stringify(data), { EX: ttl }));
            return true;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.cache(key, data, ttl)
                : false;
        }
    }
    async getCache(key) {
        try {
            const data = await this.withRedis(() => this.client.get(`cache:${key}`));
            return data ? JSON.parse(data) : null;
        }
        catch {
            return this.useMemoryFallback ? this.memoryStore.getCache(key) : null;
        }
    }
    async invalidateCache(pattern) {
        try {
            await this.withRedis(async () => {
                const keys = await this.client.keys(`cache:${pattern}`);
                if (keys.length > 0)
                    await this.client.del(keys);
            });
            return true;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.invalidateCache(pattern)
                : false;
        }
    }
    // ================== DISTRIBUTED LOCK ==================
    async acquireLock(resource, ttl = 30) {
        try {
            const lockValue = crypto_1.default.randomUUID();
            const result = await this.withRedis(() => this.client.set(`lock:${resource}`, lockValue, { NX: true, EX: ttl }));
            return result === "OK" ? lockValue : null;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.acquireLock(resource, ttl)
                : null;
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
            const result = await this.withRedis(() => this.client.eval(script, {
                keys: [`lock:${resource}`],
                arguments: [lockValue],
            }));
            return result === 1;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.releaseLock(resource, lockValue)
                : false;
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
            const result = await this.withRedis(() => this.client.eval(script, {
                keys: [key],
                arguments: [window.toString()],
            }));
            return result <= limit;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.checkRateLimit(key, limit, window)
                : true; // fail open
        }
    }
    // ================== SET OPERATIONS ==================
    async sadd(key, value) {
        try {
            await this.withRedis(() => this.client.sAdd(key, value));
            return true;
        }
        catch {
            return this.useMemoryFallback ? this.memoryStore.sadd(key, value) : false;
        }
    }
    async srem(key, value) {
        try {
            await this.withRedis(() => this.client.sRem(key, value));
            return true;
        }
        catch {
            return this.useMemoryFallback ? this.memoryStore.srem(key, value) : false;
        }
    }
    async smembers(key) {
        try {
            return await this.withRedis(() => this.client.sMembers(key));
        }
        catch {
            return this.useMemoryFallback ? this.memoryStore.smembers(key) : [];
        }
    }
    // ================== COUNTERS ==================
    async incr(key) {
        try {
            return await this.withRedis(() => this.client.incr(key));
        }
        catch {
            return this.useMemoryFallback ? this.memoryStore.incr(key) : 0;
        }
    }
    async expire(key, ttl) {
        try {
            await this.withRedis(() => this.client.expire(key, ttl));
            return true;
        }
        catch {
            return this.useMemoryFallback ? this.memoryStore.expire(key, ttl) : false;
        }
    }
    async set(key, value, ttl) {
        try {
            await this.withRedis(() => ttl
                ? this.client.set(key, value, { EX: ttl })
                : this.client.set(key, value));
            return true;
        }
        catch {
            return this.useMemoryFallback
                ? this.memoryStore.set(key, value, ttl)
                : false;
        }
    }
    async get(key) {
        try {
            return await this.withRedis(() => this.client.get(key));
        }
        catch {
            return this.useMemoryFallback ? this.memoryStore.get(key) : null;
        }
    }
    async del(key) {
        try {
            await this.withRedis(() => this.client.del(key));
            return true;
        }
        catch {
            return this.useMemoryFallback ? this.memoryStore.del(key) : false;
        }
    }
    // ================== HEALTH CHECK ==================
    async isHealthy() {
        if (this.canAttemptRedis()) {
            try {
                await this.withRedis(() => this.client.ping());
                return true;
            }
            catch {
                // fall through
            }
        }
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
            breakerOpen: Date.now() < this.breakerOpenUntil,
            consecutiveFailures: this.consecutiveFailures,
            url: process.env.REDIS_URL || "redis://localhost:6379",
        };
    }
}
exports.RedisClient = RedisClient;
