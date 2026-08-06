"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildMerchantContext = buildMerchantContext;
exports.resolveMerchantContext = resolveMerchantContext;
function buildMerchantContext(merchant) {
    // const tier = MerchantTierResolver.resolve(merchant);
    return {
        id: merchant.id,
        tier: merchant.tier,
        isVerified: merchant.isVerified,
        isSuspended: merchant.isSuspended,
    };
}
function resolveMerchantContext(merchant, environment) {
    return {
        balanceField: environment === "LIVE" ? "liveBalance" : "testBalance",
        currency: environment === "LIVE" ? merchant.liveCurrency : merchant.testCurrency,
    };
}
