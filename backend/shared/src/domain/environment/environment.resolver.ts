// backend/shared/src/domain/environment/environment.resolver.ts
import { KYCStatus } from "@shared/generated/prisma";
import { MerchantMode } from "./merchant.mode";

/** SINGLE SOURCE OF TRUTH FOR ENVIRONMENT RESOLUTION */
export class EnvironmentResolver {
  /** resolve merchant's current mode based on verification status */
  static resolve(merchant: {
    isVerified: boolean;
    kycStatus: string;
    isSuspended?: boolean;
    limitedLive?: boolean;
    isDemo?: boolean;
  }): MerchantMode {
    // Demo accounts are ALWAYS TEST.
    if (merchant.isDemo) {
      return MerchantMode.TEST;
    }
    // priority 2: check if suspended
    if (merchant.isSuspended) {
      return MerchantMode.SUSPENDED;
    }

    // priority 3: check if verified and approved
    if (merchant.isVerified && merchant.kycStatus === KYCStatus.APPROVED) {
      // check if in limited mode (soft launch, testing with real money)
      if (merchant.limitedLive) {
        return MerchantMode.LIMITED;
      }
      return MerchantMode.LIVE;
    }

    // default: TEST mode
    return MerchantMode.TEST;
  }

  /** check if merchant can use live API keys */
  static canUseLiveKeys(mode: MerchantMode): boolean {
    return mode === MerchantMode.LIVE || mode === MerchantMode.LIMITED;
  }

  /** check if merchant can process real money */
  static canProcessRealMoney(mode: MerchantMode): boolean {
    return mode === MerchantMode.LIVE || mode === MerchantMode.LIMITED;
  }

  /** Check if merchant is in test mode */
  static isTestMode(mode: MerchantMode): boolean {
    return mode === MerchantMode.TEST;
  }

  /** Get human-readable mode description */
  static getModeDescription(mode: MerchantMode): string {
    switch (mode) {
      case MerchantMode.TEST:
        return "Test Mode - Simulated payments only";
      case MerchantMode.LIMITED:
        return "Limited Live - Real payments with volume limits";
      case MerchantMode.LIVE:
        return "Live Mode - Full payment processing";
      case MerchantMode.SUSPENDED:
        return "Suspended - Account access restricted";
      default:
        return "Unknown Mode";
    }
  }
}
