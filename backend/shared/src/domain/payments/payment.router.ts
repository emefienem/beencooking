// backend/shared/src/domain/payments/payment.router.ts

import { EnvironmentResolver } from "../environment/environment.resolver";
import { MerchantMode } from "../environment/merchant.mode";

/** ROUTES PAYMENTS TO CORRECT RAILS BASED ON MERCHANT MODE */
export class PaymentRouter {
  /** determine which payment rail to use */
  static route(
    merchant: any
  ): "REAL_RAILS" | "LIMITED_REAL_RAILS" | "SIMULATED" {
    const mode = EnvironmentResolver.resolve(merchant);

    switch (mode) {
      case MerchantMode.LIVE:
        return "REAL_RAILS"; // full real payment processing

      case MerchantMode.LIMITED:
        return "LIMITED_REAL_RAILS"; // real rails with volume caps

      case MerchantMode.TEST:
      case MerchantMode.SUSPENDED:
      default:
        return "SIMULATED"; // simulated payments
    }
  }

  /**
   * Check if should use simulation
   */
  static shouldSimulate(merchant: any): boolean {
    return this.route(merchant) === "SIMULATED";
  }
}
