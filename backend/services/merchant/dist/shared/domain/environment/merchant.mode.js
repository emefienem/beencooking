"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MerchantMode = void 0;
// backend/shared/src/domain/environment/merchant.mode.ts
var MerchantMode;
(function (MerchantMode) {
    MerchantMode["TEST"] = "TEST";
    MerchantMode["LIMITED"] = "LIMITED";
    MerchantMode["LIVE"] = "LIVE";
    MerchantMode["SUSPENDED"] = "SUSPENDED";
})(MerchantMode || (exports.MerchantMode = MerchantMode = {}));
