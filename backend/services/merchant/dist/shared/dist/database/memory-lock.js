"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MemoryStore = void 0;
// backend/shared/src/database/memory-lock.ts
const crypto_1 = __importDefault(require("crypto"));
class MemoryStore {
    constructor() {
        this.locks = new Map();
        this.rateLimits = new Map();
        this.sessions = new Map();
        this.caches = new Map();
        this.sets = new Map();
        this.counters = new Map();
        this.cleanupInterval = null;
        // Clean up expired entries every minute
        this.cleanupInterval = setInterval(() => {
            this.cleanupExpired();
        }, 60000);
    }
    cleanupExpired() {
        const now = Date.now();
        // Clean locks
        for (const [key, lock] of this.locks.entries()) {
            if (lock.expiresAt <= now) {
                this.locks.delete(key);
            }
        }
        // Clean rate limits
        for (const [key, rateLimit] of this.rateLimits.entries()) {
            if (rateLimit.resetTime <= now) {
                this.rateLimits.delete(key);
            }
        }
        // Clean sessions
        for (const [key, session] of this.sessions.entries()) {
            if (session.expiresAt <= now) {
                this.sessions.delete(key);
            }
        }
        // Clean caches
        for (const [key, cache] of this.caches.entries()) {
            if (cache.expiresAt <= now) {
                this.caches.delete(key);
            }
        }
        // Clean sets (no expiration, but we can check if set is empty)
        for (const [key, set] of this.sets.entries()) {
            if (set.size === 0) {
                this.sets.delete(key);
            }
        }
        // Clean expired counters (counters don't expire automatically)
        // We'll keep them until manually cleared
    }
    destroy() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
        }
    }
    // ================== LOCKS ==================
    acquireLock(resource, ttlSeconds) {
        const now = Date.now();
        const existingLock = this.locks.get(resource);
        // Check if lock exists and is still valid
        if (existingLock && existingLock.expiresAt > now) {
            return null; // Lock is held by someone else
        }
        // Create new lock
        const lockValue = crypto_1.default.randomUUID();
        this.locks.set(resource, {
            value: lockValue,
            expiresAt: now + ttlSeconds * 1000,
        });
        return lockValue;
    }
    releaseLock(resource, lockValue) {
        const lock = this.locks.get(resource);
        if (lock && lock.value === lockValue) {
            this.locks.delete(resource);
            return true;
        }
        return false;
    }
    // ================== RATE LIMITING ==================
    checkRateLimit(key, limit, windowSeconds) {
        const now = Date.now();
        const rateLimit = this.rateLimits.get(key);
        if (!rateLimit || rateLimit.resetTime <= now) {
            // New window
            this.rateLimits.set(key, {
                count: 1,
                resetTime: now + windowSeconds * 1000,
            });
            return true;
        }
        if (rateLimit.count >= limit) {
            return false;
        }
        rateLimit.count++;
        return true;
    }
    // ================== SESSIONS ==================
    setSession(userId, sessionId, data, ttlSeconds) {
        const key = `session:${userId}:${sessionId}`;
        this.sessions.set(key, {
            data,
            expiresAt: Date.now() + ttlSeconds * 1000,
        });
        return true;
    }
    getSession(userId, sessionId) {
        const key = `session:${userId}:${sessionId}`;
        const session = this.sessions.get(key);
        if (!session)
            return null;
        if (session.expiresAt <= Date.now()) {
            this.sessions.delete(key);
            return null;
        }
        return session.data;
    }
    deleteSession(userId, sessionId) {
        const key = `session:${userId}:${sessionId}`;
        return this.sessions.delete(key);
    }
    deleteAllSessions(userId) {
        const prefix = `session:${userId}:`;
        let deleted = false;
        for (const key of this.sessions.keys()) {
            if (key.startsWith(prefix)) {
                this.sessions.delete(key);
                deleted = true;
            }
        }
        return deleted;
    }
    // ================== CACHING ==================
    cache(key, data, ttlSeconds) {
        this.caches.set(key, {
            data,
            expiresAt: Date.now() + ttlSeconds * 1000,
        });
        return true;
    }
    getCache(key) {
        const cache = this.caches.get(key);
        if (!cache)
            return null;
        if (cache.expiresAt <= Date.now()) {
            this.caches.delete(key);
            return null;
        }
        return cache.data;
    }
    invalidateCache(pattern) {
        let invalidated = false;
        for (const key of this.caches.keys()) {
            if (key.includes(pattern)) {
                this.caches.delete(key);
                invalidated = true;
            }
        }
        return invalidated;
    }
    // ================== SET OPERATIONS ==================
    sadd(key, value) {
        if (!this.sets.has(key)) {
            this.sets.set(key, new Set());
        }
        this.sets.get(key).add(value);
        return true;
    }
    srem(key, value) {
        const set = this.sets.get(key);
        if (!set)
            return false;
        return set.delete(value);
    }
    smembers(key) {
        const set = this.sets.get(key);
        return set ? Array.from(set) : [];
    }
    // ================== COUNTERS ==================
    incr(key) {
        const current = this.counters.get(key) || 0;
        const newValue = current + 1;
        this.counters.set(key, newValue);
        return newValue;
    }
    expire(key, ttlSeconds) {
        // For counters, we'll store expiration separately
        const value = this.counters.get(key);
        if (value !== undefined) {
            setTimeout(() => {
                this.counters.delete(key);
            }, ttlSeconds * 1000);
            return true;
        }
        return false;
    }
    // ================== KEY-VALUE ==================
    set(key, value, ttlSeconds) {
        if (ttlSeconds) {
            this.caches.set(key, {
                data: value,
                expiresAt: Date.now() + ttlSeconds * 1000,
            });
        }
        else {
            this.caches.set(key, {
                data: value,
                expiresAt: Infinity,
            });
        }
        return true;
    }
    get(key) {
        const cache = this.caches.get(key);
        if (!cache)
            return null;
        if (cache.expiresAt <= Date.now()) {
            this.caches.delete(key);
            return null;
        }
        return cache.data;
    }
    del(key) {
        return this.caches.delete(key);
    }
    // ================== HEALTH ==================
    isHealthy() {
        return true; // In-memory store is always healthy
    }
    getStats() {
        return {
            locks: this.locks.size,
            rateLimits: this.rateLimits.size,
            sessions: this.sessions.size,
            caches: this.caches.size,
            sets: this.sets.size,
            counters: this.counters.size,
        };
    }
}
exports.MemoryStore = MemoryStore;
