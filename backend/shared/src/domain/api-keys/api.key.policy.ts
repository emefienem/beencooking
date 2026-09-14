// backend/shared/src/domain/api-keys/api.key.policy.ts
import { ApiKeyEnvironment } from "@shared/generated/prisma";
import { EnvironmentResolver } from "../environment/environment.resolver";
import { MerchantMode } from "../environment/merchant.mode";

/** CENTRALIZED API KEY RULES */
export class ApiKeyPolicy {
  /** Check if merchant can generate live API keys */
  static canGenerateLiveKey(merchant: any): boolean {
    if (merchant.isDemo) return false;
    const mode = EnvironmentResolver.resolve(merchant);
    return EnvironmentResolver.canUseLiveKeys(mode);
  }

  /** check if merchant can use specific key type */
  static canUseKey(environment: ApiKeyEnvironment, merchant: any): boolean {
    if (merchant.isDemo && environment === ApiKeyEnvironment.LIVE) return false;

    const mode = EnvironmentResolver.resolve(merchant);

    // TEST keys work everywhere except suspension
    if (environment === ApiKeyEnvironment.TEST) {
      return mode !== MerchantMode.SUSPENDED;
    }

    // LIVE keys only in LIVE / LIMITED
    if (environment === ApiKeyEnvironment.LIVE) {
      return EnvironmentResolver.canUseLiveKeys(mode);
    }

    return false;
  }

  /** validate API key format */
  static validateKeyFormat(apiKey: string): boolean {
    return apiKey.startsWith("sk_test_") || apiKey.startsWith("sk_live_");
  }

  /**
   * get key type from API key */
  static getKeyType(apiKey: string): "sk_test" | "sk_live" | null {
    if (apiKey.startsWith("sk_test_")) return "sk_test";
    if (apiKey.startsWith("sk_live_")) return "sk_live";
    return null;
  }
}
