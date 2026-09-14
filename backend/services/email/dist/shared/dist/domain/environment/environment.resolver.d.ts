import { MerchantMode } from "./merchant.mode";
/** SINGLE SOURCE OF TRUTH FOR ENVIRONMENT RESOLUTION */
export declare class EnvironmentResolver {
    /** resolve merchant's current mode based on verification status */
    static resolve(merchant: {
        isVerified: boolean;
        kycStatus: string;
        isSuspended?: boolean;
        limitedLive?: boolean;
        isDemo?: boolean;
    }): MerchantMode;
    /** check if merchant can use live API keys */
    static canUseLiveKeys(mode: MerchantMode): boolean;
    /** check if merchant can process real money */
    static canProcessRealMoney(mode: MerchantMode): boolean;
    /** Check if merchant is in test mode */
    static isTestMode(mode: MerchantMode): boolean;
    /** Get human-readable mode description */
    static getModeDescription(mode: MerchantMode): string;
}
//# sourceMappingURL=environment.resolver.d.ts.map