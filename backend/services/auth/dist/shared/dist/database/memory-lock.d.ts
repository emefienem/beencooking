export declare class MemoryStore {
    private locks;
    private rateLimits;
    private sessions;
    private caches;
    private sets;
    private counters;
    private cleanupInterval;
    constructor();
    private cleanupExpired;
    destroy(): void;
    acquireLock(resource: string, ttlSeconds: number): string | null;
    releaseLock(resource: string, lockValue: string): boolean;
    checkRateLimit(key: string, limit: number, windowSeconds: number): boolean;
    setSession(userId: string, sessionId: string, data: any, ttlSeconds: number): boolean;
    getSession(userId: string, sessionId: string): any | null;
    deleteSession(userId: string, sessionId: string): boolean;
    deleteAllSessions(userId: string): boolean;
    cache<T>(key: string, data: T, ttlSeconds: number): boolean;
    getCache<T>(key: string): T | null;
    invalidateCache(pattern: string): boolean;
    sadd(key: string, value: string): boolean;
    srem(key: string, value: string): boolean;
    smembers(key: string): string[];
    incr(key: string): number;
    expire(key: string, ttlSeconds: number): boolean;
    set(key: string, value: string, ttlSeconds?: number): boolean;
    get(key: string): string | null;
    del(key: string): boolean;
    isHealthy(): boolean;
    getStats(): any;
}
//# sourceMappingURL=memory-lock.d.ts.map