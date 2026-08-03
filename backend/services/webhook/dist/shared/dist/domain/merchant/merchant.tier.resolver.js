"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MerchantTierResolver = exports.MerchantTier = void 0;
// backend/shared/src/domain/merchant/merchant.tier.resolver.ts
var MerchantTier;
(function (MerchantTier) {
    MerchantTier["NEW"] = "NEW";
    MerchantTier["VERIFIED"] = "VERIFIED";
    MerchantTier["ENTERPRISE"] = "ENTERPRISE";
    MerchantTier["RESTRICTED"] = "RESTRICTED";
})(MerchantTier || (exports.MerchantTier = MerchantTier = {}));
class MerchantTierResolver {
    static resolve(merchant) {
        if (merchant.tier === MerchantTier.RESTRICTED)
            return MerchantTier.RESTRICTED;
        if (merchant.tier === MerchantTier.ENTERPRISE)
            return MerchantTier.ENTERPRISE;
        if (merchant.isVerified)
            return MerchantTier.VERIFIED;
        return MerchantTier.NEW;
    }
}
exports.MerchantTierResolver = MerchantTierResolver;
