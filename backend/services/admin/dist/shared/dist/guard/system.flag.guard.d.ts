import { RedisClient } from "../database/redis";
export declare class SystemFlagGuard {
    private static redis;
    static initialize(redis: RedisClient): void;
    /**
     * Get a system flag value with Redis cache + database fallback
     * Follows the same pattern as AdminService.getSystemFlag()
     */
    private static getSystemFlagValue;
    /**
     * Non-blocking Redis cache update
     */
    private static updateRedisCache;
    /**
     * Check if maintenance mode is active
     * @throws Error if maintenance mode is enabled
     */
    static ensureNotInMaintenanceMode(): Promise<void>;
    /**
     * Check if payments are enabled
     * @throws Error if payments are disabled
     */
    static ensurePaymentsEnabled(): Promise<void>;
    /**
     * Check if webhooks are enabled
     * @throws Error if webhooks are disabled
     */
    static ensureWebhooksEnabled(): Promise<void>;
    /**
     * Check if risk engine is enabled
     * @throws Error if risk engine is disabled
     */
    static ensureRiskEngineEnabled(): Promise<void>;
    /**
     * Check if risk engine is enabled (non-throwing version)
     * Returns false if disabled, allowing graceful degradation
     */
    static isRiskEngineEnabled(): Promise<boolean>;
    /**
     * Check if webhooks are enabled (non-throwing version)
     * Returns false if disabled, allowing graceful degradation
     */
    static isWebhooksEnabled(): Promise<boolean>;
    /**
     * Batch check multiple flags
     */
    static checkFlags(flags: Array<"maintenance" | "payments" | "webhooks" | "riskEngine">): Promise<void>;
    /**
     * Force refresh cache for a specific flag from database
     * Useful after admin updates a flag
     */
    static refreshCache(key: string): Promise<void>;
    /**
     * Force refresh all system flags cache from database
     * Useful after system startup or bulk updates
     */
    static refreshAllCache(): Promise<void>;
}
//# sourceMappingURL=system.flag.guard.d.ts.map