// backend/shared/src/database/redis.ts
import { createClient, RedisClientType } from "redis";
import { Logger } from "../logger/logger";
import { MemoryStore } from "./memory-lock";
import crypto from "crypto";

export class RedisClient {
  private client: RedisClientType;
  private connected: boolean = false;
  private isConnecting: boolean = false;
  private redisAvailable: boolean = false;
  private memoryStore: MemoryStore;
  private useMemoryFallback: boolean = true;

  constructor(useMemoryFallback: boolean = true) {
    this.useMemoryFallback = useMemoryFallback;
    this.memoryStore = new MemoryStore();

    const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
    this.client = createClient({
      url: redisUrl,
      socket: {
        reconnectStrategy: false, // handling reconnection "ourselves"
      },
    });

    // Only log errors during normal operation, not during connection attempts
    this.client.on("error", (err) => {
      if (this.connected) {
        Logger.error("Redis error during operation", {
          message: err.message,
          code: err.code,
        });
      }
      this.connected = false;
      this.redisAvailable = false;
    });

    this.client.on("connect", () => {
      if (!this.isConnecting) {
        Logger.info("Redis reconnected");
      }
    });

    this.client.on("ready", () => {
      this.connected = true;
      this.redisAvailable = true;
      Logger.info("Redis is ready");
    });

    this.client.on("end", () => {
      this.connected = false;
      this.redisAvailable = false;
      Logger.warn("Redis connection closed");
    });
  }

  async connect(
    maxRetries: number = 10,
    baseDelay: number = 1000,
  ): Promise<boolean> {
    this.isConnecting = true;
    let attempt = 0;

    while (attempt < maxRetries) {
      try {
        attempt++;

        Logger.info(
          attempt === 1
            ? "Connecting to Redis..."
            : `Redis connection attempt ${attempt}/${maxRetries}`,
        );

        await this.client.connect();

        this.connected = true;
        this.redisAvailable = true;
        this.isConnecting = false;

        Logger.info("✓ Redis connected successfully");

        return true;
      } catch (err: any) {
        const delay = Math.min(baseDelay * Math.pow(1.5, attempt - 1), 10000);

        Logger.warn("Redis connection failed", {
          attempt,
          error: err.message,
        });

        if (attempt >= maxRetries) {
          this.connected = false;
          this.redisAvailable = false;
          this.isConnecting = false;

          if (this.useMemoryFallback) {
            Logger.warn("Redis unavailable — using in-memory fallback");
          } else {
            Logger.warn("Redis unavailable — continuing in degraded mode");
          }
          return false;
        }

        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    return false;
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      try {
        await this.client.quit();
        this.connected = false;
        this.redisAvailable = false;
        Logger.info("Redis disconnected gracefully");
      } catch (err: any) {
        Logger.warn("Redis disconnect error", { error: err.message });
        await this.client.disconnect();
      }
    }

    if (this.memoryStore) {
      this.memoryStore.destroy();
    }
  }

  // ================== PRIVATE HELPERS ==================
  private async ensureConnection(): Promise<boolean> {
    if (!this.redisAvailable || !this.connected) {
      return false;
    }

    try {
      await this.client.ping();
      return true;
    } catch (err) {
      this.connected = false;
      this.redisAvailable = false;
      return false;
    }
  }

  private isRedisAvailable(): boolean {
    return this.connected && this.redisAvailable;
  }

  // ================== SESSIONS ==================
  async setSession(
    userId: string,
    sessionId: string,
    data: any,
    ttl: number = 604800,
  ): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        const key = `session:${userId}:${sessionId}`;
        await this.client.set(key, JSON.stringify(data), { EX: ttl });
        return true;
      } catch (err: any) {
        Logger.warn("Failed to set session in Redis, falling back to memory", {
          userId,
          sessionId,
          error: err.message,
        });
      }
    }

    // Fallback to memory
    if (this.useMemoryFallback) {
      Logger.debug("Using memory fallback for setSession", {
        userId,
        sessionId,
      });
      return this.memoryStore.setSession(userId, sessionId, data, ttl);
    }

    return false;
  }

  async getSession(userId: string, sessionId: string): Promise<any | null> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        const key = `session:${userId}:${sessionId}`;
        const data = await this.client.get(key);
        if (data) {
          return JSON.parse(data);
        }
      } catch (err: any) {
        Logger.warn(
          "Failed to get session from Redis, falling back to memory",
          {
            userId,
            sessionId,
            error: err.message,
          },
        );
      }
    }

    // Fallback to memory
    if (this.useMemoryFallback) {
      Logger.debug("Using memory fallback for getSession", {
        userId,
        sessionId,
      });
      return this.memoryStore.getSession(userId, sessionId);
    }

    return null;
  }

  async deleteSession(userId: string, sessionId: string): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        const key = `session:${userId}:${sessionId}`;
        await this.client.del(key);
        return true;
      } catch (err: any) {
        Logger.warn(
          "Failed to delete session from Redis, falling back to memory",
          {
            userId,
            sessionId,
            error: err.message,
          },
        );
      }
    }

    // Fallback to memory
    if (this.useMemoryFallback) {
      return this.memoryStore.deleteSession(userId, sessionId);
    }

    return false;
  }

  async deleteAllSessions(userId: string): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        const keys = await this.client.keys(`session:${userId}:*`);
        if (keys.length > 0) {
          await this.client.del(keys);
          Logger.info("Deleted all sessions for user", {
            userId,
            count: keys.length,
          });
        }
        return true;
      } catch (err: any) {
        Logger.warn(
          "Failed to delete sessions from Redis, falling back to memory",
          {
            userId,
            error: err.message,
          },
        );
      }
    }

    // Fallback to memory
    if (this.useMemoryFallback) {
      return this.memoryStore.deleteAllSessions(userId);
    }

    return false;
  }

  // ================== CACHING ==================
  async cache<T>(key: string, data: T, ttl: number = 3600): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        await this.client.set(`cache:${key}`, JSON.stringify(data), {
          EX: ttl,
        });
        return true;
      } catch (err: any) {
        Logger.warn("Failed to cache in Redis, falling back to memory", {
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

  async getCache<T>(key: string): Promise<T | null> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        const data = await this.client.get(`cache:${key}`);
        if (data) {
          return JSON.parse(data);
        }
      } catch (err: any) {
        Logger.warn("Failed to get cache from Redis, falling back to memory", {
          key,
          error: err.message,
        });
      }
    }

    // Fallback to memory
    if (this.useMemoryFallback) {
      return this.memoryStore.getCache<T>(key);
    }

    return null;
  }

  async invalidateCache(pattern: string): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        const keys = await this.client.keys(`cache:${pattern}`);
        if (keys.length > 0) {
          await this.client.del(keys);
          Logger.info("Cache invalidated in Redis", {
            pattern,
            count: keys.length,
          });
        }
        return true;
      } catch (err: any) {
        Logger.warn(
          "Failed to invalidate cache in Redis, falling back to memory",
          {
            pattern,
            error: err.message,
          },
        );
      }
    }

    // Fallback to memory
    if (this.useMemoryFallback) {
      return this.memoryStore.invalidateCache(pattern);
    }

    return false;
  }

  // ================== DISTRIBUTED LOCK ==================
  async acquireLock(
    resource: string,
    ttl: number = 30,
  ): Promise<string | null> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        const lockKey = `lock:${resource}`;
        const lockValue = crypto.randomUUID();

        const result = await this.client.set(lockKey, lockValue, {
          NX: true,
          EX: ttl,
        });

        if (result === "OK") {
          return lockValue;
        }
        return null;
      } catch (err: any) {
        Logger.warn("Failed to acquire lock in Redis, falling back to memory", {
          resource,
          error: err.message,
        });
      }
    }

    // Fallback to memory
    if (this.useMemoryFallback) {
      Logger.debug("Using memory fallback for acquireLock", { resource });
      return this.memoryStore.acquireLock(resource, ttl);
    }

    return null;
  }

  async releaseLock(resource: string, lockValue: string): Promise<boolean> {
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
      } catch (err: any) {
        Logger.warn("Failed to release lock in Redis, falling back to memory", {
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
  async checkRateLimit(
    key: string,
    limit: number,
    window: number,
  ): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        const script = `
          local current = redis.call("incr", KEYS[1])
          if current == 1 then
            redis.call("expire", KEYS[1], ARGV[1])
          end
          return current
        `;
        const result: any = await this.client.eval(script, {
          keys: [key],
          arguments: [window.toString()],
        });
        return result <= limit;
      } catch (err: any) {
        Logger.warn(
          "Rate limit check failed in Redis, falling back to memory",
          {
            key,
            error: err.message,
          },
        );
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
  async sadd(key: string, value: string): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        await this.client.sAdd(key, value);
        return true;
      } catch (err: any) {
        Logger.warn("Redis SADD failed, falling back to memory", {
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

  async srem(key: string, value: string): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        await this.client.sRem(key, value);
        return true;
      } catch (err: any) {
        Logger.warn("Redis SREM failed, falling back to memory", {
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

  async smembers(key: string): Promise<string[]> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        return await this.client.sMembers(key);
      } catch (err: any) {
        Logger.warn("Redis SMEMBERS failed, falling back to memory", {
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
  async incr(key: string): Promise<number> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        return await this.client.incr(key);
      } catch (err: any) {
        Logger.warn("Redis INCR failed, falling back to memory", {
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

  async expire(key: string, ttl: number): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        await this.client.expire(key, ttl);
        return true;
      } catch (err: any) {
        Logger.warn("Redis EXPIRE failed, falling back to memory", {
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

  async set(key: string, value: string, ttl?: number): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        if (ttl) {
          await this.client.set(key, value, { EX: ttl });
        } else {
          await this.client.set(key, value);
        }
        return true;
      } catch (err: any) {
        Logger.warn("Redis SET failed, falling back to memory", {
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

  async get(key: string): Promise<string | null> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        return await this.client.get(key);
      } catch (err: any) {
        Logger.warn("Redis GET failed, falling back to memory", {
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

  async del(key: string): Promise<boolean> {
    if (this.isRedisAvailable() && (await this.ensureConnection())) {
      try {
        await this.client.del(key);
        return true;
      } catch (err: any) {
        Logger.warn("Redis DEL failed, falling back to memory", {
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
  async isHealthy(): Promise<boolean> {
    if (this.isRedisAvailable()) {
      try {
        await this.client.ping();
        return true;
      } catch (err: any) {
        Logger.warn("Redis health check failed", { error: err.message });
      }
    }

    // Memory fallback is always healthy
    return this.useMemoryFallback;
  }

  // ================== CONNECTION STATUS ==================
  isConnected(): boolean {
    return this.connected && this.redisAvailable;
  }

  isUsingMemoryFallback(): boolean {
    return this.useMemoryFallback && !this.isConnected();
  }

  getMemoryStats(): any {
    return this.memoryStore.getStats();
  }

  getConnectionStatus(): {
    connected: boolean;
    isConnecting: boolean;
    redisAvailable: boolean;
    usingMemoryFallback: boolean;
    url: string;
  } {
    return {
      connected: this.connected,
      isConnecting: this.isConnecting,
      redisAvailable: this.redisAvailable,
      usingMemoryFallback: this.useMemoryFallback && !this.isConnected(),
      url: process.env.REDIS_URL || "redis://localhost:6379",
    };
  }
}
