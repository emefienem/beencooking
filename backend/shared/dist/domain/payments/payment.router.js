"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentRouter = void 0;
// backend/shared/src/domain/payments/payment.router.ts
const environment_resolver_1 = require("../environment/environment.resolver");
const merchant_mode_1 = require("../environment/merchant.mode");
/** ROUTES PAYMENTS TO CORRECT RAILS BASED ON MERCHANT MODE */
class PaymentRouter {
    /** determine which payment rail to use */
    static route(merchant) {
        const mode = environment_resolver_1.EnvironmentResolver.resolve(merchant);
        switch (mode) {
            case merchant_mode_1.MerchantMode.LIVE:
                return "REAL_RAILS"; // full real payment processing
            case merchant_mode_1.MerchantMode.LIMITED:
                return "LIMITED_REAL_RAILS"; // real rails with volume caps
            case merchant_mode_1.MerchantMode.TEST:
            case merchant_mode_1.MerchantMode.SUSPENDED:
            default:
                return "SIMULATED"; // simulated payments
        }
    }
    /**
     * Check if should use simulation
     */
    static shouldSimulate(merchant) {
        return this.route(merchant) === "SIMULATED";
    }
}
exports.PaymentRouter = PaymentRouter;
