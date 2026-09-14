"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EnvironmentResolver = void 0;
// backend/shared/src/domain/environment/environment.resolver.ts
const prisma_1 = require("../../generated/prisma");
const merchant_mode_1 = require("./merchant.mode");
/** SINGLE SOURCE OF TRUTH FOR ENVIRONMENT RESOLUTION */
class EnvironmentResolver {
    /** resolve merchant's current mode based on verification status */
    static resolve(merchant) {
        // Demo accounts are ALWAYS TEST.
        if (merchant.isDemo) {
            return merchant_mode_1.MerchantMode.TEST;
        }
        // priority 2: check if suspended
        if (merchant.isSuspended) {
            return merchant_mode_1.MerchantMode.SUSPENDED;
        }
        // priority 3: check if verified and approved
        if (merchant.isVerified && merchant.kycStatus === prisma_1.KYCStatus.APPROVED) {
            // check if in limited mode (soft launch, testing with real money)
            if (merchant.limitedLive) {
                return merchant_mode_1.MerchantMode.LIMITED;
            }
            return merchant_mode_1.MerchantMode.LIVE;
        }
        // default: TEST mode
        return merchant_mode_1.MerchantMode.TEST;
    }
    /** check if merchant can use live API keys */
    static canUseLiveKeys(mode) {
        return mode === merchant_mode_1.MerchantMode.LIVE || mode === merchant_mode_1.MerchantMode.LIMITED;
    }
    /** check if merchant can process real money */
    static canProcessRealMoney(mode) {
        return mode === merchant_mode_1.MerchantMode.LIVE || mode === merchant_mode_1.MerchantMode.LIMITED;
    }
    /** Check if merchant is in test mode */
    static isTestMode(mode) {
        return mode === merchant_mode_1.MerchantMode.TEST;
    }
    /** Get human-readable mode description */
    static getModeDescription(mode) {
        switch (mode) {
            case merchant_mode_1.MerchantMode.TEST:
                return "Test Mode - Simulated payments only";
            case merchant_mode_1.MerchantMode.LIMITED:
                return "Limited Live - Real payments with volume limits";
            case merchant_mode_1.MerchantMode.LIVE:
                return "Live Mode - Full payment processing";
            case merchant_mode_1.MerchantMode.SUSPENDED:
                return "Suspended - Account access restricted";
            default:
                return "Unknown Mode";
        }
    }
}
exports.EnvironmentResolver = EnvironmentResolver;
