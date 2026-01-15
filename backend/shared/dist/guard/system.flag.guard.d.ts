import { RedisClient } from "@shared/database/redis";
export declare class SystemFlagGuard {
    private static redis;
    static initialize(redis: RedisClient): void;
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
}
//# sourceMappingURL=system.flag.guard.d.ts.map