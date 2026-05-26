"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildMerchantContext = buildMerchantContext;
exports.resolveMerchantContext = resolveMerchantContext;
// backend/shared/src/domain/merchant/merchant.context.factory.ts
const merchant_tier_resolver_1 = require("./merchant.tier.resolver");
function buildMerchantContext(merchant) {
    const tier = merchant_tier_resolver_1.MerchantTierResolver.resolve(merchant);
    return {
        id: merchant.id,
        tier,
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
