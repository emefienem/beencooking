import { PaymentProvider, RoutingMode } from "../../../generated/prisma";
import { PaymentProviderGateway } from "./types";
export interface MerchantProviderContext {
    providerRoutingMode: RoutingMode;
    preferredProvider: PaymentProvider | null;
    enabledProviders: PaymentProvider[];
    adyenMerchantAccount: string | null;
}
/**
 * The single place both Stripe and Adyen plug into. Everything else
 * (PaymentService, RefundService, etc.) should talk to this registry, not
 * to StripeService/AdyenService directly, so adding a third provider later
 * means writing one more gateway + one more `register()` call at startup —
 * not touching payment/refund logic again.
 */
export declare class PaymentProviderRegistry {
    private gateways;
    register(gateway: PaymentProviderGateway): void;
    get(provider: PaymentProvider): PaymentProviderGateway;
    isRegistered(provider: PaymentProvider): boolean;
    registeredProviders(): PaymentProvider[];
    /** Providers this merchant can actually route to right now: enabled AND
     *  has whatever provider-specific config is required. Stripe currently
     *  needs nothing merchant-specific (LIVE charges run on the platform
     *  account, per your existing processPayment code — Connect is only
     *  used for payouts). Adyen needs adyenMerchantAccount on file. */
    private configuredProviders;
    /**
     * Picks which provider handles this charge.
     *  1. `requestedProvider` — an explicit choice (customer picked it at
     *     checkout, or a caller passed one) wins if it's actually configured.
     *  2. MANUAL routing mode falls back to the merchant's preferredProvider.
     *  3. AUTOMATIC picks the first configured provider in enabledProviders
     *     order.
     *
     * On (3): this is intentionally the simplest possible automatic policy —
     * first-configured-wins, not success-rate- or cost-based routing. Real
     * "smart" automatic routing (route by historical decline rate per BIN/
     * country, or by provider cost) is a meaningfully bigger feature; this
     * gives us the extension point (this method) without pretending the
     * algorithm behind it is more sophisticated than it is.
     */
    selectProvider(merchant: MerchantProviderContext, requestedProvider?: PaymentProvider | null, excluding?: PaymentProvider[]): PaymentProvider;
    /** Best next provider to suggest after `failedProvider` failed with a
     *  retryable-with-other-provider failure. Returns null if the merchant
     *  has nothing else configured. */
    recommendFallback(merchant: MerchantProviderContext, failedProvider: PaymentProvider): PaymentProvider | null;
    configuredPayoutProviders(merchant: MerchantProviderContext): PaymentProvider[];
}
//# sourceMappingURL=payment-provider.registry.d.ts.map