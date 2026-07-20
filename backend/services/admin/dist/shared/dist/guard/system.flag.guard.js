"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SystemFlagGuard = void 0;
const logger_1 = require("../logger/logger");
const global_prisma_1 = require("../database/global-prisma");
class SystemFlagGuard {
    static initialize(redis) {
        this.redis = redis;
    }
    /**
     * Get a system flag value with Redis cache + database fallback
     * Follows the same pattern as AdminService.getSystemFlag()
     */
    static async getSystemFlagValue(key, defaultValue) {
        // Try Redis first for performance
        try {
            if (this.redis.isConnected()) {
                const value = await this.redis.get(key);
                if (value !== null) {
                    logger_1.Logger.debug(`System flag ${key} found in Redis: ${value}`);
                    return value;
                }
            }
        }
        catch (err) {
            logger_1.Logger.warn(`Redis GET failed for ${key}, falling back to database`, {
                error: err,
            });
        }
        // Fallback to database (source of truth)
        try {
            const setting = await global_prisma_1.GlobalPrisma.systemSetting.findUnique({
                where: { key },
            });
            if (setting) {
                logger_1.Logger.debug(`System flag ${key} found in database: ${setting.value}`);
                // Update Redis cache for next time (non-blocking)
                this.updateRedisCache(key, setting.value).catch((err) => {
                    logger_1.Logger.warn(`Failed to update Redis cache for ${key}`, {
                        error: err,
                    });
                });
                return setting.value;
            }
            // Create default setting if it doesn't exist
            logger_1.Logger.info(`Creating default system flag: ${key} = ${defaultValue}`);
            await global_prisma_1.GlobalPrisma.systemSetting.create({
                data: { key, value: defaultValue },
            });
            // Update Redis cache (non-blocking)
            this.updateRedisCache(key, defaultValue).catch((err) => {
                logger_1.Logger.warn(`Failed to update Redis cache for ${key}`, { error: err });
            });
            return defaultValue;
        }
        catch (error) {
            logger_1.Logger.error(`Database error getting system flag ${key}`, {
                error: error.message,
            });
            // Return default as last resort
            return defaultValue;
        }
    }
    /**
     * Non-blocking Redis cache update
     */
    static async updateRedisCache(key, value) {
        try {
            if (this.redis.isConnected()) {
                // Cache with TTL of 1 hour - system flags rarely change
                await this.redis.set(key, value, 3600);
                logger_1.Logger.debug(`Updated Redis cache for ${key} = ${value}`);
            }
        }
        catch (err) {
            // Redis failure is non-critical - just log
            logger_1.Logger.warn(`Redis SET failed for ${key}`, { error: err });
        }
    }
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
    static async ensurePaymentsEnabled() {
        const value = await this.getSystemFlagValue("system:payments_enabled", "true");
        if (value === "false") {
            logger_1.Logger.warn("Operation blocked: Payments disabled");
            throw new Error("Payment processing is temporarily unavailable. Please try again later.");
        }
    }
    /**
     * Check if webhooks are enabled
     * @throws Error if webhooks are disabled
     */
    static async ensureWebhooksEnabled() {
        const value = await this.getSystemFlagValue("system:webhooks_enabled", "true");
        if (value === "false") {
            logger_1.Logger.warn("Webhook blocked: Webhooks disabled");
            throw new Error("Webhook delivery is temporarily disabled.");
        }
    }
    /**
     * Check if risk engine is enabled
     * @throws Error if risk engine is disabled
     */
    static async ensureRiskEngineEnabled() {
        const value = await this.getSystemFlagValue("system:risk_engine_enabled", "true");
        if (value === "false") {
            logger_1.Logger.warn("Risk scoring blocked: Risk engine disabled");
            throw new Error("Risk assessment is temporarily unavailable.");
        }
    }
    /**
     * Check if risk engine is enabled (non-throwing version)
     * Returns false if disabled, allowing graceful degradation
     */
    static async isRiskEngineEnabled() {
        const value = await this.getSystemFlagValue("system:risk_engine_enabled", "true");
        return value === "true";
    }
    /**
     * Check if webhooks are enabled (non-throwing version)
     * Returns false if disabled, allowing graceful degradation
     */
    static async isWebhooksEnabled() {
        const value = await this.getSystemFlagValue("system:webhooks_enabled", "true");
        return value === "true";
    }
    /**
     * Batch check multiple flags
     */
    static async checkFlags(flags) {
        const checks = flags.map((flag) => {
            switch (flag) {
                case "maintenance":
                    return this.ensureNotInMaintenanceMode();
                case "payments":
                    return this.ensurePaymentsEnabled();
                case "webhooks":
                    return this.ensureWebhooksEnabled();
                case "riskEngine":
                    return this.ensureRiskEngineEnabled();
            }
        });
        await Promise.all(checks);
    }
    /**
     * Force refresh cache for a specific flag from database
     * Useful after admin updates a flag
     */
    static async refreshCache(key) {
        try {
            const setting = await global_prisma_1.GlobalPrisma.systemSetting.findUnique({
                where: { key },
            });
            if (setting) {
                await this.updateRedisCache(key, setting.value);
                logger_1.Logger.info(`Cache refreshed for ${key} = ${setting.value}`);
            }
        }
        catch (error) {
            logger_1.Logger.error(`Failed to refresh cache for ${key}`, {
                error: error.message,
            });
        }
    }
    /**
     * Force refresh all system flags cache from database
     * Useful after system startup or bulk updates
     */
    static async refreshAllCache() {
        try {
            const settings = await global_prisma_1.GlobalPrisma.systemSetting.findMany({
                where: {
                    key: {
                        in: [
                            "system:maintenance_mode",
                            "system:payments_enabled",
                            "system:risk_engine_enabled",
                            "system:webhooks_enabled",
                        ],
                    },
                },
            });
            for (const setting of settings) {
                await this.updateRedisCache(setting.key, setting.value);
            }
            logger_1.Logger.info(`All system flags cache refreshed (${settings.length} flags)`);
        }
        catch (error) {
            logger_1.Logger.error("Failed to refresh all system flags cache", {
                error: error.message,
            });
        }
    }
}
exports.SystemFlagGuard = SystemFlagGuard;
