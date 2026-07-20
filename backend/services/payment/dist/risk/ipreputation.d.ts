export interface IPReputationResult {
    isProxy: boolean;
    isVPN: boolean;
    isTor: boolean;
    isDatacenter: boolean;
    fraudScore: number;
    abuseConfidence: number;
    degraded: boolean;
}
export declare class IPReputationService {
    private static IPQS_KEY;
    private static ABUSE_KEY;
    private static TIMEOUT_MS;
    private static cache;
    private static CACHE_TTL_MS;
    private static pendingChecks;
    private static isProcessing;
    /**
     * Check IP reputation - returns cached result if available, otherwise returns default
     * and triggers background check
     */
    static checkIP(ip: string, options?: {
        waitForResult?: boolean;
        timeoutMs?: number;
    }): Promise<IPReputationResult>;
    /**
     * Get cached result if fresh
     */
    private static getCachedResult;
    /**
     * Perform actual IP reputation check with timeout
     */
    private static performIPCheck;
    /**
     * Trigger background check without blocking
     */
    private static triggerBackgroundCheck;
    /**
     * Wait for background checks to complete (for testing/graceful shutdown)
     */
    static waitForPendingChecks(): Promise<void>;
    /**
     * Get default result when checks fail
     */
    private static getDefaultResult;
    private static fetchWithTimeout;
    private static checkIPQS;
    private static checkAbuseIPDB;
    /**
     * Clear cache (for testing)
     */
    static clearCache(): void;
}
