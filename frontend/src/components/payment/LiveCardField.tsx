import { CardElement } from "@stripe/react-stripe-js";
import { useState } from "react";
import type { StripeCardElementChangeEvent } from "@stripe/stripe-js";

interface LiveCardFieldProps {
  onChange?: (event: StripeCardElementChangeEvent) => void;
  disabled?: boolean;
}

export function LiveCardField({ onChange, disabled }: LiveCardFieldProps) {
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [empty, setEmpty] = useState(true);

  const handleChange = (event: StripeCardElementChangeEvent) => {
    setError(event.error?.message ?? null);
    setEmpty(event.empty);
    onChange?.(event);
  };

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-foreground">
        Card details
      </label>
      <div
        className={`rounded-lg border bg-surface px-3.5 py-3 transition-all ${
          error
            ? "border-destructive"
            : focused
              ? "border-transparent ring-2 ring-ring"
              : "border-input"
        } ${disabled ? "opacity-60" : ""}`}
      >
        <CardElement
          options={{
            disabled,
            hidePostalCode: true,
            style: {
              base: {
                fontSize: "14px",
                fontFamily: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
                color: "inherit",
                "::placeholder": { color: "#8a8a9a" },
              },
              invalid: { color: "#c0392b" },
            },
          }}
          onChange={handleChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </div>
      {error ? (
        <p className="mt-1.5 text-[12.5px] text-destructive">{error}</p>
      ) : (
        empty && (
          <p className="mt-1.5 text-[12.5px] text-muted-foreground">
            Card number, expiry, and CVV — processed directly by Stripe.
          </p>
        )
      )}
    </div>
  );
}
