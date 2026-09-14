import { useState } from "react";
import type { FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
} from "lucide-react";
import toast from "react-hot-toast";
import type {
  Environment,
  PaymentMethod,
  PrepareSubscriptionData,
  SubscriptionPlan,
} from "@/types/index.types";
import {
  formatCardNumber,
  formatExpiryDate,
  formatMoney,
} from "@/utils/helper";

interface SubscriptionPaymentFormProps {
  plan: SubscriptionPlan;
  environment: Environment | undefined;
  isTrial: boolean;
  prepareSubscription: (input: PrepareSubscriptionData) => Promise<any>;
  isPreparing: boolean;
  preparedSubscription?: any;
  prepareError?: Error | null;
}

export function SubscriptionPaymentForm({
  plan,
  environment,
  isTrial,
  prepareSubscription,
  isPreparing,
  preparedSubscription,
  prepareError,
}: SubscriptionPaymentFormProps) {
  const [email, setEmail] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [success, setSuccess] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  const isLive = environment === "live";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setClientError(null);
    setSubmitted(true);

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setClientError("Please enter your email address.");
      setSubmitted(false);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setClientError("Please enter a valid email address.");
      setSubmitted(false);
      return;
    }

    if (!cardholderName.trim()) {
      setClientError("Please enter the cardholder name.");
      setSubmitted(false);
      return;
    }

    if (!cardNumber.trim()) {
      setClientError("Please enter your card number.");
      setSubmitted(false);
      return;
    }

    if (!expiry.trim()) {
      setClientError("Please enter your card expiry date.");
      setSubmitted(false);
      return;
    }

    if (!cvc.trim()) {
      setClientError("Please enter your card security code.");
      setSubmitted(false);
      return;
    }

    /*
     * ---------------------------------------------------------
     * IMPORTANT
     *
     * In a real LIVE integration you should NOT send raw
     * card numbers to EBINUM.
     *
     * The card should be tokenized by your payment provider
     * (for example Stripe Elements) and only the resulting
     * payment method ID should reach your backend.
     *
     * This form therefore treats the card fields as demo/test
     * fields until provider tokenization is connected.
     * ---------------------------------------------------------
     */

    try {
      const last4 = cardNumber.replace(/\D/g, "").slice(-4);

      const input: PrepareSubscriptionData = {
        customerEmail: normalizedEmail,

        paymentMethod: "CARD" as PaymentMethod,

        paymentDetails: {
          cardLast4: last4,

          /*
           * TEST MODE:
           *
           * These fields can be used by your test payment
           * implementation.
           *
           * LIVE MODE:
           *
           * Replace this with the payment provider's
           * generated payment method ID.
           */
          ...(isLive
            ? {}
            : {
                cardToken: `test_card_${last4}`,
              }),
        },

        userAgent:
          typeof navigator !== "undefined" ? navigator.userAgent : undefined,

        deviceFingerprint: undefined,
      };

      const result = await prepareSubscription(input);

      if (result.trial === true && result.requiresPayment === false) {
        setSuccess(true);

        toast.success("Your subscription has started.");

        return;
      }

      if (result.requiresPayment && result.paymentIntent) {
        toast.success("Payment is ready to be completed.");

        /*
         * TODO:
         *
         * Navigate to your payment confirmation screen
         * or confirm the PaymentIntent with Stripe.js.
         */

        return;
      }

      setSuccess(true);

      toast.success("Subscription prepared successfully.");
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Unable to prepare subscription.";

      setClientError(message);
      setSubmitted(false);
      toast.error(message);
    }
  };

  if (success) {
    return (
      <div className="bg-card border border-border rounded-2xl p-8 shadow-sm">
        <div className="text-center">
          <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-success/10">
            <CheckCircle2 className="h-8 w-8 text-success" />
          </div>

          <h2 className="font-display text-2xl font-bold text-foreground">
            Subscription started
          </h2>

          <p className="mt-2 text-sm text-muted-foreground">
            Your subscription to{" "}
            <span className="font-medium text-foreground">{plan.name}</span> has
            been created successfully.
          </p>

          {isTrial && preparedSubscription?.trialEndDate && (
            <div className="mt-6 rounded-xl border border-border bg-surface p-4 text-sm">
              <p className="text-muted-foreground">Your free trial ends on</p>

              <p className="mt-1 font-semibold text-foreground">
                {new Date(
                  preparedSubscription.trialEndDate,
                ).toLocaleDateString()}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-card border border-border rounded-2xl p-6 shadow-sm"
    >
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="font-display text-xl font-bold text-foreground">
            {isTrial ? "Start your free trial" : "Complete your subscription"}
          </h2>

          <p className="text-sm text-muted-foreground mt-1">
            Enter your details below.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="w-3.5 h-3.5" />
          Secure checkout
        </div>
      </div>

      {clientError && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4">
          <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />

          <p className="text-sm text-destructive">{clientError}</p>
        </div>
      )}

      {prepareError && !clientError && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4">
          <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />

          <p className="text-sm text-destructive">{prepareError.message}</p>
        </div>
      )}

      {/* CUSTOMER DETAILS */}
      <div className="mb-6">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-foreground">
            Customer details
          </h3>
        </div>

        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-foreground mb-2"
          >
            Email address
          </label>

          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="john@example.com"
            disabled={isPreparing}
            autoComplete="email"
            required
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:opacity-60"
          />

          <p className="mt-2 text-xs text-muted-foreground">
            We'll use this email for your subscription and billing
            notifications.
          </p>
        </div>
      </div>

      {/* CARD */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <CreditCard className="w-4 h-4 text-muted-foreground" />

          <h3 className="text-sm font-semibold text-foreground">
            Payment method
          </h3>
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="cardholderName"
              className="block text-sm font-medium text-foreground mb-2"
            >
              Cardholder name
            </label>

            <input
              id="cardholderName"
              type="text"
              value={cardholderName}
              onChange={(event) => setCardholderName(event.target.value)}
              placeholder="John Doe"
              disabled={isPreparing}
              autoComplete="cc-name"
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="cardNumber"
              className="block text-sm font-medium text-foreground mb-2"
            >
              Card number
            </label>

            <input
              id="cardNumber"
              type="text"
              inputMode="numeric"
              value={cardNumber}
              onChange={(event) =>
                setCardNumber(formatCardNumber(event.target.value))
              }
              placeholder="4242 4242 4242 4242"
              disabled={isPreparing}
              autoComplete="cc-number"
              maxLength={19}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="expiry"
                className="block text-sm font-medium text-foreground mb-2"
              >
                Expiry
              </label>

              <input
                id="expiry"
                type="text"
                value={expiry}
                onChange={(e) => setExpiry(formatExpiryDate(e.target.value))}
                placeholder="MM/YY"
                maxLength={5}
                disabled={isPreparing}
                autoComplete="cc-exp"
                className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
              />
            </div>

            <div>
              <label
                htmlFor="cvc"
                className="block text-sm font-medium text-foreground mb-2"
              >
                CVC
              </label>

              <input
                id="cvc"
                type="password"
                value={cvc}
                onChange={(e) => setCvc(e.target.value)}
                placeholder="123"
                disabled={isPreparing}
                autoComplete="cc-csc"
                maxLength={3}
                className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SUMMARY */}
      <div className="border-t border-border pt-5 mb-5">
        <div className="flex justify-between items-center">
          <span className="text-sm text-muted-foreground">
            {isTrial ? "Due today" : "Today's payment"}
          </span>

          <span className="font-display text-xl font-bold text-foreground">
            {formatMoney(
              plan.currency,
              isTrial ? plan.setupFee || 0 : plan.amount + (plan.setupFee || 0),
            )}
          </span>
        </div>

        <p className="text-xs text-muted-foreground mt-2">
          {isTrial
            ? `Your ${plan.trialPeriodDays}-day trial begins today.`
            : `Then ${formatMoney(
                plan.currency,
                plan.amount,
              )} / ${plan.interval.toLowerCase()}.`}
        </p>
      </div>

      {/* SUBMIT */}
      <button
        type="submit"
        disabled={isPreparing || submitted}
        className="w-full rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPreparing ? (
          <span className="flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Preparing subscription...
          </span>
        ) : isTrial ? (
          `Start ${plan.trialPeriodDays}-day trial`
        ) : (
          `Pay ${formatMoney(
            plan.currency,
            plan.amount + (plan.setupFee || 0),
          )}`
        )}
      </button>

      <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Lock className="w-3.5 h-3.5" />

        <span>Your payment information is securely handled.</span>
      </div>
    </form>
  );
}
