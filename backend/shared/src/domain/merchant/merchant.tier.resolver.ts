// backend/shared/src/domain/merchant/merchant.tier.resolver.ts
export enum MerchantTier {
  NEW = "NEW",
  VERIFIED = "VERIFIED",
  ENTERPRISE = "ENTERPRISE",
  RESTRICTED = "RESTRICTED",
}

export class MerchantTierResolver {
  static resolve(merchant: any): MerchantTier {
    if (merchant.tier === MerchantTier.RESTRICTED)
      return MerchantTier.RESTRICTED;

    if (merchant.tier === MerchantTier.ENTERPRISE)
      return MerchantTier.ENTERPRISE;

    if (merchant.isVerified) return MerchantTier.VERIFIED;

    return MerchantTier.NEW;
  }
}
