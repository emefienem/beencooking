export declare function buildMerchantContext(merchant: any): {
    id: any;
    tier: import("./merchant.tier.resolver").MerchantTier;
    isVerified: any;
    isSuspended: any;
};
export declare function resolveMerchantContext(merchant?: any, environment?: "LIVE" | "TEST"): {
    balanceField: string;
    currency: any;
};
//# sourceMappingURL=merchant.context.factory.d.ts.map