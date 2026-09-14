"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiKeyPolicy = void 0;
// backend/shared/src/domain/api-keys/api.key.policy.ts
const prisma_1 = require("../../generated/prisma");
const environment_resolver_1 = require("../environment/environment.resolver");
const merchant_mode_1 = require("../environment/merchant.mode");
/** CENTRALIZED API KEY RULES */
class ApiKeyPolicy {
    /** Check if merchant can generate live API keys */
    static canGenerateLiveKey(merchant) {
        if (merchant.isDemo)
            return false;
        const mode = environment_resolver_1.EnvironmentResolver.resolve(merchant);
        return environment_resolver_1.EnvironmentResolver.canUseLiveKeys(mode);
    }
    /** check if merchant can use specific key type */
    static canUseKey(environment, merchant) {
        if (merchant.isDemo && environment === prisma_1.ApiKeyEnvironment.LIVE)
            return false;
        const mode = environment_resolver_1.EnvironmentResolver.resolve(merchant);
        // TEST keys work everywhere except suspension
        if (environment === prisma_1.ApiKeyEnvironment.TEST) {
            return mode !== merchant_mode_1.MerchantMode.SUSPENDED;
        }
        // LIVE keys only in LIVE / LIMITED
        if (environment === prisma_1.ApiKeyEnvironment.LIVE) {
            return environment_resolver_1.EnvironmentResolver.canUseLiveKeys(mode);
        }
        return false;
    }
    /** validate API key format */
    static validateKeyFormat(apiKey) {
        return apiKey.startsWith("sk_test_") || apiKey.startsWith("sk_live_");
    }
    /**
     * get key type from API key */
    static getKeyType(apiKey) {
        if (apiKey.startsWith("sk_test_"))
            return "sk_test";
        if (apiKey.startsWith("sk_live_"))
            return "sk_live";
        return null;
    }
}
exports.ApiKeyPolicy = ApiKeyPolicy;
