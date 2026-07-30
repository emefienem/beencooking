"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IPReputationService = void 0;
// backend/services/payment/src/risk/ipreputation.ts
const logger_1 = require("@shared/logger/logger");
class IPReputationService {
    /**
     * Check IP reputation - returns cached result if available, otherwise returns default
     * and triggers background check
     */
    static async checkIP(ip, options) {
        // Check cache first
        const cached = this.getCachedResult(ip);
        if (cached) {
            logger_1.Logger.debug("IP reputation cache hit", { ip });
            return cached;
        }
        // If we want to wait for the result (for immediate use)
        if (options?.waitForResult) {
            try {
                const result = await this.performIPCheck(ip, options.timeoutMs);
                return result;
            }
            catch (error) {
                logger_1.Logger.warn("IP reputation check failed", { ip, error });
                return this.getDefaultResult(ip);
            }
        }
        // Non-blocking: return default and trigger background check
        logger_1.Logger.debug("IP reputation check queued for background processing", {
            ip,
        });
        this.triggerBackgroundCheck(ip);
        return this.getDefaultResult(ip);
    }
    /**
     * Get cached result if fresh
     */
    static getCachedResult(ip) {
        const cached = this.cache.get(ip);
        if (cached && Date.now() - cached.timestamp < this.CACHE_TTL_MS) {
            return cached.result;
        }
        return null;
    }
    /**
     * Perform actual IP reputation check with timeout
     */
    static async performIPCheck(ip, timeoutMs) {
        const timeout = timeoutMs || this.TIMEOUT_MS;
        try {
            const [ipqsResult, abuseResult] = await Promise.allSettled([
                this.checkIPQS(ip, timeout),
                this.checkAbuseIPDB(ip, timeout),
            ]);
            const ipqs = ipqsResult.status === "fulfilled" ? ipqsResult.value : null;
            const abuse = abuseResult.status === "fulfilled" ? abuseResult.value : null;
            const result = {
                isProxy: ipqs?.proxy || false,
                isVPN: ipqs?.vpn || false,
                isTor: ipqs?.tor || false,
                isDatacenter: ipqs?.host || false,
                fraudScore: ipqs?.fraud_score ?? 0,
                abuseConfidence: abuse?.confidence ?? 0,
                degraded: ipqsResult.status === "rejected" || abuseResult.status === "rejected",
            };
            // Cache the result
            this.cache.set(ip, { result, timestamp: Date.now() });
            return result;
        }
        catch (error) {
            logger_1.Logger.error("IP reputation check failed", { ip, error });
            throw error;
        }
    }
    /**
     * Trigger background check without blocking
     */
    static triggerBackgroundCheck(ip) {
        // If check already in progress, don't start another
        if (this.pendingChecks.has(ip)) {
            return;
        }
        const checkPromise = this.performIPCheck(ip)
            .catch((error) => {
            logger_1.Logger.error("Background IP check failed", { ip, error });
            return this.getDefaultResult(ip);
        })
            .finally(() => {
            this.pendingChecks.delete(ip);
        });
        this.pendingChecks.set(ip, checkPromise);
    }
    /**
     * Wait for background checks to complete (for testing/graceful shutdown)
     */
    static async waitForPendingChecks() {
        if (this.pendingChecks.size === 0)
            return;
        await Promise.allSettled(this.pendingChecks.values());
    }
    /**
     * Get default result when checks fail
     */
    static getDefaultResult(ip) {
        return {
            isProxy: false,
            isVPN: false,
            isTor: false,
            isDatacenter: false,
            fraudScore: 0,
            abuseConfidence: 0,
            degraded: true,
        };
    }
    static async fetchWithTimeout(url, timeoutMs, options) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(url, { ...options, signal: controller.signal });
            return res;
        }
        finally {
            clearTimeout(timer);
        }
    }
    static async checkIPQS(ip, timeoutMs) {
        const res = await this.fetchWithTimeout(`https://ipqualityscore.com/api/json/ip/${this.IPQS_KEY}/${ip}`, timeoutMs);
        return res.json();
    }
    static async checkAbuseIPDB(ip, timeoutMs) {
        const res = await this.fetchWithTimeout(`https://api.abuseipdb.com/api/v2/check?ipAddress=${ip}`, timeoutMs, {
            headers: {
                Key: this.ABUSE_KEY,
                Accept: "application/json",
            },
        });
        const data = await res.json();
        return {
            confidence: data?.data?.abuseConfidenceScore ?? 0,
        };
    }
    /**
     * Clear cache (for testing)
     */
    static clearCache() {
        this.cache.clear();
        this.pendingChecks.clear();
    }
}
exports.IPReputationService = IPReputationService;
IPReputationService.IPQS_KEY = process.env.IPQS_API_KEY;
IPReputationService.ABUSE_KEY = process.env.ABUSEIPDB_API_KEY;
IPReputationService.TIMEOUT_MS = 1500;
// Cache for IP reputation results (in-memory for speed)
IPReputationService.cache = new Map();
IPReputationService.CACHE_TTL_MS = 3600000; // 1 hour
// Background processing queue
IPReputationService.pendingChecks = new Map();
IPReputationService.isProcessing = false;
