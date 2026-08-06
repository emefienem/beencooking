import { useMemo } from "react";
import type { ReactNode } from "react";
import { Elements } from "@stripe/react-stripe-js";
import { getStripePromise, resolveCssVar } from "@/lib/stripe";

interface StripeProviderProps {
  env: string | undefined;
  children: ReactNode;
}

export function StripeProvider({ env, children }: StripeProviderProps) {
  // loadStripe() is idempotent per key (cached in lib/stripe.ts), so this is
  // cheap to recompute on every render.
  const stripePromise = useMemo(() => getStripePromise(env), [env]);

  const appearance = useMemo(
    () => ({
      theme: "stripe" as const,
      variables: {
        colorPrimary: resolveCssVar("--ring", "#4a5a8f"),
        colorBackground: resolveCssVar("--surface", "#ffffff"),
        colorText: resolveCssVar("--foreground", "#1a1a2e"),
        colorDanger: resolveCssVar("--destructive", "#c0392b"),
        colorTextPlaceholder: resolveCssVar("--muted-foreground", "#8a8a9a"),
        fontFamily: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
        borderRadius: "8px",
        fontSizeBase: "14px",
      },
      rules: {
        ".Input": {
          border: `1px solid ${resolveCssVar("--input", "#e0e0e6")}`,
          boxShadow: "none",
          padding: "10px 12px",
        },
        ".Input:focus": {
          border: `1px solid ${resolveCssVar("--ring", "#4a5a8f")}`,
          boxShadow: `0 0 0 2px ${resolveCssVar("--ring", "#4a5a8f")}33`,
        },
      },
    }),
    [],
  );

  // usePaymentCheckout calls useStripe()/useElements() unconditionally
  // (they're React hooks, so they can't be called conditionally in the
  // component that uses them). That means <Elements> has to always be an
  // ancestor, in test mode too — otherwise those hooks throw "Could not
  // find Elements context" instead of just returning null.
  //
  // Stripe's hooks handle "not loaded" / "no key" fine on their own: passing
  // a promise that resolves to null just makes useStripe()/useElements()
  // return null until/unless it resolves. They only throw when there's no
  // <Elements> ancestor at all — which is the bug this avoids.
  return (
    <Elements stripe={stripePromise} options={{ appearance }}>
      {children}
    </Elements>
  );
}
