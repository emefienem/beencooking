export declare class RedisClient {
    private client;
    private connected;
    private isConnecting;
    constructor();
    connect(maxRetries?: number, baseDelay?: number): Promise<boolean>;
    disconnect(): Promise<void>;
    set(key: string, value: string, ttl?: number): Promise<void>;
    get(key: string): Promise<string | null>;
    del(key: string): Promise<void>;
    setSession(userId: string, sessionId: string, data: any, ttl?: number): Promise<void>;
    getSession(userId: string, sessionId: string): Promise<any | null>;
    deleteSession(userId: string, sessionId: string): Promise<void>;
    deleteAllSessions(userId: string): Promise<void>;
    cache<T>(key: string, data: T, ttl?: number): Promise<void>;
    getCache<T>(key: string): Promise<T | null>;
    invalidateCache(pattern: string): Promise<void>;
    acquireLock(resource: string, ttl?: number): Promise<string | null>;
    releaseLock(resource: string, lockValue: string): Promise<boolean>;
    checkRateLimit(key: string, limit: number, window: number): Promise<boolean>;
    sadd(key: string, value: string): Promise<void>;
    srem(key: string, value: string): Promise<void>;
    smembers(key: string): Promise<string[]>;
    incr(key: string): Promise<number>;
    expire(key: string, ttl: number): Promise<void>;
    isHealthy(): Promise<boolean>;
    isConnected(): boolean;
    getConnectionStatus(): {
        connected: boolean;
        isConnecting: boolean;
        url: string;
    };
}
//# sourceMappingURL=redis.d.ts.map