export declare class RedisClient {
    private client;
    private connected;
    private isConnecting;
    private redisAvailable;
    private memoryStore;
    private useMemoryFallback;
    private consecutiveFailures;
    private breakerOpenUntil;
    constructor(useMemoryFallback?: boolean);
    connect(maxRetries?: number, baseDelay?: number): Promise<boolean>;
    disconnect(): Promise<void>;
    /** Is it even worth trying Redis right now? */
    private canAttemptRedis;
    private recordSuccess;
    private recordFailure;
    /**
     * Runs a redis operation with a hard timeout. No ping-before-command —
     * the command itself is the health check. On timeout or error, records
     * a breaker failure and rejects so callers fall back to memory.
     */
    private withRedis;
    setSession(userId: string, sessionId: string, data: any, ttl?: number): Promise<boolean>;
    getSession(userId: string, sessionId: string): Promise<any | null>;
    deleteSession(userId: string, sessionId: string): Promise<boolean>;
    deleteAllSessions(userId: string): Promise<boolean>;
    cache<T>(key: string, data: T, ttl?: number): Promise<boolean>;
    getCache<T>(key: string): Promise<T | null>;
    invalidateCache(pattern: string): Promise<boolean>;
    acquireLock(resource: string, ttl?: number): Promise<string | null>;
    releaseLock(resource: string, lockValue: string): Promise<boolean>;
    checkRateLimit(key: string, limit: number, window: number): Promise<boolean>;
    sadd(key: string, value: string): Promise<boolean>;
    srem(key: string, value: string): Promise<boolean>;
    smembers(key: string): Promise<string[]>;
    incr(key: string): Promise<number>;
    expire(key: string, ttl: number): Promise<boolean>;
    set(key: string, value: string, ttl?: number): Promise<boolean>;
    get(key: string): Promise<string | null>;
    del(key: string): Promise<boolean>;
    isHealthy(): Promise<boolean>;
    isConnected(): boolean;
    isUsingMemoryFallback(): boolean;
    getMemoryStats(): any;
    getConnectionStatus(): {
        connected: boolean;
        isConnecting: boolean;
        redisAvailable: boolean;
        usingMemoryFallback: boolean;
        breakerOpen: boolean;
        consecutiveFailures: number;
        url: string;
    };
}
//# sourceMappingURL=redis.d.ts.map