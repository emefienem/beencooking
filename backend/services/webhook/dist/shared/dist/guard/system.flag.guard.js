"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SystemFlagGuard = void 0;
// backend/shared/guards/system.flag.guard.ts
const logger_1 = require("../logger/logger");
const global_prisma_1 = require("../database/global-prisma");
class SystemFlagGuard {
    // private static redis: RedisClient;
    static async initialize() {
        const flags = await global_prisma_1.GlobalPrisma.systemSetting.findMany();
        this.cache.clear();
        for (const flag of flags) {
            this.cache.set(flag.key, flag.value);
        }
        this.initialized = true;
        logger_1.Logger.info(`Loaded ${flags.length} system flags into memory (pid=${process.pid})`);
    }
    static async refresh() {
        try {
            const flags = await global_prisma_1.GlobalPrisma.systemSetting.findMany();
            for (const flag of flags) {
                this.cache.set(flag.key, flag.value);
            }
            logger_1.Logger.info("System flag cache refreshed");
        }
        catch (err) {
            logger_1.Logger.error("Failed to refresh system flags", {
                error: err.message,
            });
        }
    }
    /**
     * Get a system flag value with Redis cache + database fallback
     * Follows the same pattern as AdminService.getSystemFlag()
     */
    static getSystemFlagValue(key, defaultValue) {
        if (!this.initialized) {
            logger_1.Logger.warn("SystemFlagGuard not initialized");
            return defaultValue;
        }
        return this.cache.get(key) ?? defaultValue;
    }
    /**
     * Non-blocking Redis cache update
     */
    // private static async updateRedisCache(
    //   key: string,
    //   value: string,
    // ): Promise<void> {
    //   try {
    //     if (this.redis.isConnected()) {
    //       // Cache with TTL of 1 hour - system flags rarely change
    //       await this.redis.set(key, value, 3600);
    //       // Logger.debug(`Updated Redis cache for ${key} = ${value}`);
    //     }
    //   } catch (err) {
    //     // Redis failure is non-critical - just log
    //     Logger.warn(`Redis SET failed for ${key}`, { error: err });
    //   }
    // }
    /**
     * Check if maintenance mode is active
     * @throws Error if maintenance mode is enabled
     */
    static async ensureNotInMaintenanceMode() {
        const value = await this.getSystemFlagValue("system:maintenance_mode", "false");
        if (value === "true") {
            logger_1.Logger.warn("Operation blocked: System in maintenance mode");
            throw new Error("System is currently under maintenance. Please try again later.");
        }
    }
    /**
     * Check if payments are enabled
     * @throws Error if payments are disabled
     */
    static ensurePaymentsEnabled() {
        const value = this.getSystemFlagValue("system:payments_enabled", "true");
        if (value === "false") {
            logger_1.Logger.warn("Operation blocked: Payments disabled");
            throw new Error("Payment processing is temporarily unavailable. Please try again later.");
        }
    }
    /**
     * Check if webhooks are enabled
     * @throws Error if webhooks are disabled
     */
    static ensureWebhooksEnabled() {
        const value = this.getSystemFlagValue("system:webhooks_enabled", "true");
        if (value === "false") {
            logger_1.Logger.warn("Webhook blocked: Webhooks disabled");
            throw new Error("Webhook delivery is temporarily disabled.");
        }
    }
    /**
     * Check if risk engine is enabled
     * @throws Error if risk engine is disabled
     */
    static ensureRiskEngineEnabled() {
        const value = this.getSystemFlagValue("system:risk_engine_enabled", "true");
        if (value === "false") {
            logger_1.Logger.warn("Risk scoring blocked: Risk engine disabled");
            throw new Error("Risk assessment is temporarily unavailable.");
        }
    }
    /**
     * Check if risk engine is enabled (non-throwing version)
     * Returns false if disabled, allowing graceful degradation
     */
    static isRiskEngineEnabled() {
        const value = this.getSystemFlagValue("system:risk_engine_enabled", "true");
        return value === "true";
    }
    /**
     * Check if webhooks are enabled (non-throwing version)
     * Returns false if disabled, allowing graceful degradation
     */
    static isWebhooksEnabled() {
        const value = this.getSystemFlagValue("system:webhooks_enabled", "true");
        return value === "true";
    }
    /**
     * Batch check multiple flags
     */
    static async checkFlags(flags) {
        for (const flag of flags) {
            switch (flag) {
                case "maintenance":
                    await this.ensureNotInMaintenanceMode();
                    break;
                case "payments":
                    this.ensurePaymentsEnabled();
                    break;
                case "webhooks":
                    this.ensureWebhooksEnabled();
                    break;
                case "riskEngine":
                    this.ensureRiskEngineEnabled();
                    break;
            }
        }
    }
}
exports.SystemFlagGuard = SystemFlagGuard;
SystemFlagGuard.cache = new Map();
SystemFlagGuard.initialized = false;
