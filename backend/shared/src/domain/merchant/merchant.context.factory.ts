// backend/shared/src/domain/merchant/merchant.context.factory.ts
import { MerchantTierResolver } from "./merchant.tier.resolver";

export function buildMerchantContext(merchant: any) {
  // const tier = MerchantTierResolver.resolve(merchant);

  return {
    id: merchant.id,
    tier: merchant.tier,
    isVerified: merchant.isVerified,
    isSuspended: merchant.isSuspended,
  };
}

export function resolveMerchantContext(
  merchant?: any,
  environment?: "LIVE" | "TEST",
) {
  return {
    balanceField: environment === "LIVE" ? "liveBalance" : "testBalance",
    currency:
      environment === "LIVE" ? merchant.liveCurrency : merchant.testCurrency,
  };
}
