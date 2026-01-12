// backend/shared/src/database/redis.ts
import { createClient, RedisClientType } from "redis";
import { Logger } from "../logger/logger";
import crypto from "crypto";

export class RedisClient {
  private client: RedisClientType;
  private connected: boolean = false;
  private isConnecting: boolean = false;

  constructor() {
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
    });

    this.client.on("connect", () => {
      if (!this.isConnecting) {
        Logger.info("Redis reconnected");
      }
    });

    this.client.on("ready", () => {
      this.connected = true;
    });

    this.client.on("end", () => {
      this.connected = false;
      Logger.warn("Redis connection closed");
    });
  }

  async connect(
    maxRetries: number = 10,
    baseDelay: number = 1000 // ms
  ): Promise<void> {
    this.isConnecting = true;
    let attempt = 0;
    let lastError: any = null;

    while (attempt < maxRetries) {
      try {
        attempt++;

        if (attempt === 1) {
          Logger.info("Connecting to Redis...");
        } else {
          Logger.info(`Redis connection attempt ${attempt}/${maxRetries}`);
        }

        await this.client.connect();
        this.connected = true;
        this.isConnecting = false;
        Logger.info("✓ Redis connected successfully");
        return;
      } catch (err: any) {
        lastError = err;
        const delay = Math.min(baseDelay * Math.pow(1.5, attempt - 1), 10000); // exponential backoff with cap

        if (attempt >= maxRetries) {
          this.isConnecting = false;
          Logger.error("✗ Redis connection failed after maximum retries", {
            attempts: maxRetries,
            lastError: err.message,
            url: process.env.REDIS_URL || "redis://localhost:6379",
          });
          throw new Error(`Failed to connect to Redis: ${err.message}`);
        }

        Logger.warn(`Redis connection failed, retrying in ${delay}ms...`, {
          attempt,
          error: err.message,
        });

        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      try {
        await this.client.quit();
        this.connected = false;
        Logger.info("Redis disconnected gracefully");
      } catch (err: any) {
        Logger.warn("Redis disconnect error", { error: err.message });
        await this.client.disconnect();
      }
    }
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    try {
      if (ttl) {
        await this.client.set(key, value, { EX: ttl });
      } else {
        await this.client.set(key, value);
      }
    } catch (err: any) {
      Logger.error("Redis SET failed", { key, error: err.message });
      throw err;
    }
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (err: any) {
      Logger.error("Redis GET failed", { key, error: err.message });
      throw err;
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (err: any) {
      Logger.error("Redis DEL failed", { key, error: err.message });
      throw err;
    }
  }

  // ================== SESSIONS ==================
  async setSession(
    userId: string,
    sessionId: string,
    data: any,
    ttl: number = 604800
  ): Promise<void> {
    try {
      const key = `session:${userId}:${sessionId}`;
      await this.client.set(key, JSON.stringify(data), { EX: ttl });
    } catch (err: any) {
      Logger.error("Failed to set session", {
        userId,
        sessionId,
        error: err.message,
      });
      throw err;
    }
  }

  async getSession(userId: string, sessionId: string): Promise<any | null> {
    try {
      const key = `session:${userId}:${sessionId}`;
      const data = await this.client.get(key);
      return data ? JSON.parse(data) : null;
    } catch (err: any) {
      Logger.error("Failed to get session", {
        userId,
        sessionId,
        error: err.message,
      });
      return null;
    }
  }

  async deleteSession(userId: string, sessionId: string): Promise<void> {
    try {
      const key = `session:${userId}:${sessionId}`;
      await this.client.del(key);
    } catch (err: any) {
      Logger.warn("Failed to delete session", {
        userId,
        sessionId,
        error: err.message,
      });
      // Don't throw, session deletion is not critical
    }
  }

  async deleteAllSessions(userId: string): Promise<void> {
    try {
      const keys = await this.client.keys(`session:${userId}:*`);
      if (keys.length > 0) {
        await this.client.del(keys);
        Logger.info("Deleted all sessions for user", {
          userId,
          count: keys.length,
        });
      }
    } catch (err: any) {
      Logger.warn("Failed to delete all sessions", {
        userId,
        error: err.message,
      });
    }
  }

  // ================== CACHING ==================
  async cache<T>(key: string, data: T, ttl: number = 3600): Promise<void> {
    try {
      await this.client.set(`cache:${key}`, JSON.stringify(data), { EX: ttl });
    } catch (err: any) {
      Logger.error("Failed to cache data", { key, error: err.message });
      throw err;
    }
  }

  async getCache<T>(key: string): Promise<T | null> {
    try {
      const data = await this.client.get(`cache:${key}`);
      return data ? JSON.parse(data) : null;
    } catch (err: any) {
      Logger.warn("Failed to get cache", { key, error: err.message });
      return null;
    }
  }

  async invalidateCache(pattern: string): Promise<void> {
    try {
      const keys = await this.client.keys(`cache:${pattern}`);
      if (keys.length > 0) {
        await this.client.del(keys);
        Logger.info("Cache invalidated", { pattern, count: keys.length });
      }
    } catch (err: any) {
      Logger.warn("Failed to invalidate cache", {
        pattern,
        error: err.message,
      });
    }
  }

  // ================== DISTRIBUTED LOCK ==================
  async acquireLock(
    resource: string,
    ttl: number = 30
  ): Promise<string | null> {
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
      Logger.error("Failed to acquire lock", {
        resource,
        error: err.message,
      });
      return null;
    }
  }

  async releaseLock(resource: string, lockValue: string): Promise<boolean> {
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
      Logger.error("Failed to release lock", {
        resource,
        error: err.message,
      });
      return false;
    }
  }

  // ================== RATE LIMITING ==================
  async checkRateLimit(
    key: string,
    limit: number,
    window: number
  ): Promise<boolean> {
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
      Logger.error("Rate limit check failed", {
        key,
        error: err.message,
      });
      // Fail open - allow the request if Redis is down
      return true;
    }
  }

  // ================== SET OPERATIONS ==================
  async sadd(key: string, value: string): Promise<void> {
    try {
      await this.client.sAdd(key, value);
    } catch (err: any) {
      Logger.error("Redis SADD failed", { key, value, error: err.message });
      throw err;
    }
  }

  async srem(key: string, value: string): Promise<void> {
    try {
      await this.client.sRem(key, value);
    } catch (err: any) {
      Logger.error("Redis SREM failed", { key, value, error: err.message });
      throw err;
    }
  }

  async smembers(key: string): Promise<string[]> {
    try {
      return await this.client.sMembers(key);
    } catch (err: any) {
      Logger.error("Redis SMEMBERS failed", { key, error: err.message });
      throw err;
    }
  }

  // ================== COUNTERS ==================
  async incr(key: string): Promise<number> {
    try {
      return await this.client.incr(key);
    } catch (err: any) {
      Logger.error("Redis INCR failed", { key, error: err.message });
      throw err;
    }
  }

  async expire(key: string, ttl: number): Promise<void> {
    try {
      await this.client.expire(key, ttl);
    } catch (err: any) {
      Logger.error("Redis EXPIRE failed", { key, ttl, error: err.message });
      throw err;
    }
  }

  // ================== HEALTH CHECK ==================
  async isHealthy(): Promise<boolean> {
    try {
      await this.client.ping();
      return true;
    } catch (err: any) {
      Logger.warn("Redis health check failed", { error: err.message });
      return false;
    }
  }

  // ================== CONNECTION STATUS ==================
  isConnected(): boolean {
    return this.connected;
  }

  getConnectionStatus(): {
    connected: boolean;
    isConnecting: boolean;
    url: string;
  } {
    return {
      connected: this.connected,
      isConnecting: this.isConnecting,
      url: process.env.REDIS_URL || "redis://localhost:6379",
    };
  }
}
