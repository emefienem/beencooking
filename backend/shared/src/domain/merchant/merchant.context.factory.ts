import { MerchantTierResolver } from "./merchant.tier.resolver";

export function buildMerchantContext(merchant: any) {
  const tier = MerchantTierResolver.resolve(merchant);

  return {
    id: merchant.id,
    tier,
    isVerified: merchant.isVerified,
    isSuspended: merchant.isSuspended,
  };
}
