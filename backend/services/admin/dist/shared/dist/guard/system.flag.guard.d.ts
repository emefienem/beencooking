export declare class SystemFlagGuard {
    private static cache;
    private static initialized;
    static initialize(): Promise<void>;
    static refresh(): Promise<void>;
    /**
     * Get a system flag value with Redis cache + database fallback
     * Follows the same pattern as AdminService.getSystemFlag()
     */
    private static getSystemFlagValue;
    /**
     * Non-blocking Redis cache update
     */
    /**
     * Check if maintenance mode is active
     * @throws Error if maintenance mode is enabled
     */
    static ensureNotInMaintenanceMode(): Promise<void>;
    /**
     * Check if payments are enabled
     * @throws Error if payments are disabled
     */
    static ensurePaymentsEnabled(): void;
    /**
     * Check if webhooks are enabled
     * @throws Error if webhooks are disabled
     */
    static ensureWebhooksEnabled(): void;
    /**
     * Check if risk engine is enabled
     * @throws Error if risk engine is disabled
     */
    static ensureRiskEngineEnabled(): void;
    /**
     * Check if risk engine is enabled (non-throwing version)
     * Returns false if disabled, allowing graceful degradation
     */
    static isRiskEngineEnabled(): boolean;
    /**
     * Check if webhooks are enabled (non-throwing version)
     * Returns false if disabled, allowing graceful degradation
     */
    static isWebhooksEnabled(): boolean;
    /**
     * Batch check multiple flags
     */
    static checkFlags(flags: Array<"maintenance" | "payments" | "webhooks" | "riskEngine">): Promise<void>;
}
//# sourceMappingURL=system.flag.guard.d.ts.map