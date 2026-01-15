"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RiskHelper = void 0;
// backend/services/payment/src/risk/risk.helper.ts
class RiskHelper {
    static async getRate(currency) {
        if (!currency)
            return 1; // // default to USD if missing
        const upper = currency.toUpperCase();
        if (Date.now() - this.FX_CACHE.lastUpdated > this.CACHE_TTL) {
            const res = await fetch(`https://openexchangerates.org/api/latest.json?app_id=${process.env.FX_API_KEY}`);
            const data = await res.json();
            this.FX_CACHE = {
                rates: { USD: 1, ...data.rates },
                lastUpdated: Date.now(),
            };
        }
        const rate = this.FX_CACHE.rates[upper];
        if (!rate) {
            console.warn(`Exchange rate not found for currency "${upper}", defaulting to 1`);
            return 1;
        }
        return rate;
    }
}
exports.RiskHelper = RiskHelper;
RiskHelper.FX_CACHE = {
    rates: { USD: 1 },
    lastUpdated: 0,
};
RiskHelper.CACHE_TTL = 60 * 60 * 1000;
