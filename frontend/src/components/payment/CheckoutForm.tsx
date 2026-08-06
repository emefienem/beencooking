import {
  Loader2,
  CreditCard,
  Building2,
  Smartphone,
  ShieldCheck,
} from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { PaymentMethodType } from "@/hooks/use-payment-checkout";
import type { PaymentFailureCode } from "@/types/index.types";
import { LiveCardField } from "./LiveCardField";

interface CheckoutFormProps {
  env: string | undefined;
  isLive: boolean;
  availablePaymentMethods: PaymentMethodType[];
  showSimulation: boolean;

  paymentMethod: PaymentMethodType;
  setPaymentMethod: Dispatch<SetStateAction<PaymentMethodType>>;

  cardNumber: string;
  setCardNumber: Dispatch<SetStateAction<string>>;
  expiryDate: string;
  setExpiryDate: Dispatch<SetStateAction<string>>;
  cvv: string;
  setCvv: Dispatch<SetStateAction<string>>;
  cardholderName: string;
  setCardholderName: Dispatch<SetStateAction<string>>;

  bankAccount: string;
  setBankAccount: Dispatch<SetStateAction<string>>;
  accountName: string;
  setAccountName: Dispatch<SetStateAction<string>>;

  phoneNumber: string;
  setPhoneNumber: Dispatch<SetStateAction<string>>;
  provider: string;
  setProvider: Dispatch<SetStateAction<string>>;

  simulationOutcome: "success" | "fail" | undefined;
  setSimulationOutcome: Dispatch<
    SetStateAction<"success" | "fail" | undefined>
  >;
  simulationFailureCode: PaymentFailureCode | undefined;
  setSimulationFailureCode: Dispatch<
    SetStateAction<PaymentFailureCode | undefined>
  >;

  isProcessing: boolean;
  isIntentProcessing: boolean;
  payLabel: string;
  onPay: () => void;
  onCancel: () => void;
}

const METHOD_META: Record<
  PaymentMethodType,
  { label: string; icon: typeof CreditCard }
> = {
  CARD: { label: "Card", icon: CreditCard },
  BANK_TRANSFER: { label: "Bank transfer", icon: Building2 },
  WALLET: { label: "Mobile wallet", icon: Smartphone },
};

export function CheckoutForm({
  // env,
  isLive,
  availablePaymentMethods,
  showSimulation,
  paymentMethod,
  setPaymentMethod,
  cardNumber,
  setCardNumber,
  expiryDate,
  setExpiryDate,
  cvv,
  setCvv,
  cardholderName,
  setCardholderName,
  bankAccount,
  setBankAccount,
  accountName,
  setAccountName,
  phoneNumber,
  setPhoneNumber,
  provider,
  setProvider,
  simulationOutcome,
  setSimulationOutcome,
  simulationFailureCode,
  setSimulationFailureCode,
  isProcessing,
  isIntentProcessing,
  payLabel,
  onPay,
  onCancel,
}: CheckoutFormProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      {/* Method tabs */}
      <div className="flex gap-2">
        {availablePaymentMethods.map((method) => {
          const meta = METHOD_META[method];
          const Icon = meta.icon;
          const active = paymentMethod === method;
          return (
            <button
              key={method}
              type="button"
              onClick={() => setPaymentMethod(method)}
              disabled={isProcessing}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              {meta.label}
            </button>
          );
        })}
      </div>

      {isLive && (
        <div className="mt-4 flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-secondary" />
          Only card payments are available for live transactions right now.
        </div>
      )}

      <div className="mt-6 space-y-4">
        {paymentMethod === "CARD" && isLive && (
          <>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Name on card
              </label>
              <input
                type="text"
                value={cardholderName}
                onChange={(e) => setCardholderName(e.target.value)}
                placeholder="Jane Doe"
                disabled={isProcessing}
                className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              />
            </div>

            {/* Stripe's hosted iframe — card number/expiry/CVV never touch
                our state or backend directly. */}
            <LiveCardField disabled={isProcessing} />
          </>
        )}

        {paymentMethod === "CARD" && !isLive && (
          <>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Card number
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={cardNumber}
                onChange={(e) =>
                  setCardNumber(e.target.value.replace(/\D/g, ""))
                }
                placeholder="4242 4242 4242 4242"
                disabled={isProcessing}
                maxLength={19}
                className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 font-mono text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  Expiry
                </label>
                <input
                  type="text"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  placeholder="MM/YY"
                  disabled={isProcessing}
                  maxLength={5}
                  className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 font-mono text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  CVV
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={cvv}
                  onChange={(e) => setCvv(e.target.value.replace(/\D/g, ""))}
                  placeholder="123"
                  disabled={isProcessing}
                  maxLength={4}
                  className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 font-mono text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Cardholder name
              </label>
              <input
                type="text"
                value={cardholderName}
                onChange={(e) => setCardholderName(e.target.value)}
                placeholder="Jane Doe"
                disabled={isProcessing}
                className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              />
            </div>
          </>
        )}

        {paymentMethod === "BANK_TRANSFER" && !isLive && (
          <>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Account number
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={bankAccount}
                onChange={(e) =>
                  setBankAccount(e.target.value.replace(/\D/g, ""))
                }
                placeholder="0123456789"
                disabled={isProcessing}
                className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 font-mono text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Account name
              </label>
              <input
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="Jane Doe"
                disabled={isProcessing}
                className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              />
            </div>
          </>
        )}

        {paymentMethod === "WALLET" && !isLive && (
          <>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Provider
              </label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                disabled={isProcessing}
                className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              >
                <option value="M-PESA">M-Pesa</option>
                <option value="MTN_MOMO">MTN MoMo</option>
                <option value="AIRTEL_MONEY">Airtel Money</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Phone number
              </label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+254 700 000000"
                disabled={isProcessing}
                className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              />
            </div>
          </>
        )}

        {/* Test-mode simulation controls — never rendered when isLive */}
        {showSimulation && !isLive && (
          <div className="rounded-xl border border-dashed border-border bg-muted/50 p-4">
            <p className="text-[12.5px] font-medium text-foreground">
              Simulate outcome (test mode)
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() =>
                  setSimulationOutcome(
                    simulationOutcome === "success" ? undefined : "success",
                  )
                }
                disabled={isProcessing}
                className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                  simulationOutcome === "success"
                    ? "bg-success/15 text-success"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                Force success
              </button>
              <button
                type="button"
                onClick={() =>
                  setSimulationOutcome(
                    simulationOutcome === "fail" ? undefined : "fail",
                  )
                }
                disabled={isProcessing}
                className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                  simulationOutcome === "fail"
                    ? "bg-destructive/15 text-destructive"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                Force failure
              </button>
            </div>
            {simulationOutcome === "fail" && (
              <select
                value={simulationFailureCode ?? ""}
                onChange={(e) =>
                  setSimulationFailureCode(
                    (e.target.value || undefined) as
                      | PaymentFailureCode
                      | undefined,
                  )
                }
                disabled={isProcessing}
                className="mt-2.5 w-full rounded-lg border border-input bg-surface px-3 py-2 text-[12.5px] text-foreground"
              >
                <option value="">Random failure reason</option>
                <option value="INSUFFICIENT_FUNDS">Insufficient funds</option>
                <option value="CARD_DECLINED">Card declined</option>
                <option value="INVALID_CARD">Invalid card</option>
                <option value="EXPIRED_CARD">Expired card</option>
                <option value="NETWORK_ERROR">Network error</option>
                <option value="FRAUD_SUSPECTED">Fraud suspected</option>
                <option value="RISK_BLOCKED">Risk blocked</option>
                <option value="GATEWAY_ERROR">Gateway error</option>
              </select>
            )}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isProcessing}
            className="flex-1 cursor-pointer rounded-xl border border-border py-3 text-[15px] font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onPay}
            disabled={isProcessing || isIntentProcessing}
            className="flex flex-2 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary py-3 text-[15px] font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/92 active:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isProcessing || isIntentProcessing ? (
              <>
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
                Processing…
              </>
            ) : (
              payLabel
            )}
          </button>
        </div>

        {isLive && (
          <p className="flex items-center justify-center gap-1.5 text-center text-[12px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            Payments are processed securely by Stripe.
          </p>
        )}
      </div>
    </div>
  );
}
