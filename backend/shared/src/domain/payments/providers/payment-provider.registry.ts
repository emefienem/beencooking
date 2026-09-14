import { PaymentProvider, RoutingMode } from "@shared/generated/prisma";
import { PaymentProviderGateway } from "./types";
import { SystemFlagGuard } from "@shared/guard/system.flag.guard";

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
export class PaymentProviderRegistry {
  private gateways: Map<PaymentProvider, PaymentProviderGateway> = new Map();

  register(gateway: PaymentProviderGateway): void {
    this.gateways.set(gateway.provider, gateway);
  }

  get(provider: PaymentProvider): PaymentProviderGateway {
    const gateway = this.gateways.get(provider);
    if (!gateway)
      throw new Error(`No gateway registered for provider ${provider}`);
    return gateway;
  }

  isRegistered(provider: PaymentProvider): boolean {
    return this.gateways.has(provider);
  }

  registeredProviders(): PaymentProvider[] {
    return Array.from(this.gateways.keys());
  }

  /** Providers this merchant can actually route to right now: enabled AND
   *  has whatever provider-specific config is required. Stripe currently
   *  needs nothing merchant-specific (LIVE charges run on the platform
   *  account, per your existing processPayment code — Connect is only
   *  used for payouts). Adyen needs adyenMerchantAccount on file. */
  private configuredProviders(
    merchant: MerchantProviderContext,
  ): PaymentProvider[] {
    return merchant.enabledProviders.filter((p) => {
      if (!this.gateways.has(p)) return false;
      if (!SystemFlagGuard.isProviderEnabled(p)) return false;
      if (p === PaymentProvider.ADYEN) return !!merchant.adyenMerchantAccount;
      return true;
    });
  }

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
  selectProvider(
    merchant: MerchantProviderContext,
    requestedProvider?: PaymentProvider | null,
    excluding: PaymentProvider[] = [],
  ): PaymentProvider {
    const candidates = this.configuredProviders(merchant).filter(
      (p) => !excluding.includes(p),
    );

    if (candidates.length === 0) {
      throw new Error(
        "No payment provider is available for this merchant" +
          (excluding.length
            ? " after excluding a previously failed provider"
            : ""),
      );
    }

    if (requestedProvider && candidates.includes(requestedProvider))
      return requestedProvider;

    if (
      merchant.providerRoutingMode === RoutingMode.MANUAL &&
      merchant.preferredProvider &&
      candidates.includes(merchant.preferredProvider)
    ) {
      return merchant.preferredProvider;
    }

    return candidates[0];
  }

  /** Best next provider to suggest after `failedProvider` failed with a
   *  retryable-with-other-provider failure. Returns null if the merchant
   *  has nothing else configured. */
  recommendFallback(
    merchant: MerchantProviderContext,
    failedProvider: PaymentProvider,
  ): PaymentProvider | null {
    const candidates = this.configuredProviders(merchant).filter(
      (p) => p !== failedProvider,
    );
    return candidates[0] ?? null;
  }

  configuredPayoutProviders(
    merchant: MerchantProviderContext,
  ): PaymentProvider[] {
    return this.configuredProviders(merchant).filter(
      (p) => this.get(p).supportsPayouts,
    );
  }
}
