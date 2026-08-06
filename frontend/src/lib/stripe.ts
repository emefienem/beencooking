import { loadStripe, type Stripe } from "@stripe/stripe-js";

let testPromise: Promise<Stripe | null> | null = null;
let livePromise: Promise<Stripe | null> | null = null;

export function getStripePromise(
  env: string | undefined,
): Promise<Stripe | null> {
  const isLive = env?.toLowerCase() === "live";

  if (isLive) {
    if (!testPromiseGuardLive()) return Promise.resolve(null);
    if (!livePromise) {
      livePromise = loadStripe(
        import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY_LIVE,
      );
    }
    return livePromise;
  }

  if (!import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY_TEST) {
    console.error("VITE_STRIPE_PUBLISHABLE_KEY_TEST is not set");
    return Promise.resolve(null);
  }
  if (!testPromise) {
    testPromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY_TEST);
  }
  return testPromise;
}

function testPromiseGuardLive(): boolean {
  if (!import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY_LIVE) {
    console.error("VITE_STRIPE_PUBLISHABLE_KEY_LIVE is not set");
    return false;
  }
  return true;
}

export function resolveCssVar(varName: string, fallback: string): string {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return fallback;
  }
  try {
    const probe = document.createElement("div");
    probe.style.color = `var(${varName})`;
    probe.style.display = "none";
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    document.body.removeChild(probe);
    return resolved || fallback;
  } catch {
    return fallback;
  }
}
