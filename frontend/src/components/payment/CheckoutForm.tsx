import {
  CreditCard,
  Building2,
  Smartphone,
  Loader2,
  TestTube,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";
import type { PaymentFailureCode } from "@/types/index.types";
import { formatCardNumber, formatExpiryDate } from "@/utils/helper";
import type { PaymentMethodType } from "@/hooks/use-payment-checkout";

interface CheckoutFormProps {
  env: string | undefined;
  showSimulation: boolean;
  paymentMethod: PaymentMethodType;
  setPaymentMethod: (m: PaymentMethodType) => void;
  cardNumber: string;
  setCardNumber: (v: string) => void;
  expiryDate: string;
  setExpiryDate: (v: string) => void;
  cvv: string;
  setCvv: (v: string) => void;
  cardholderName: string;
  setCardholderName: (v: string) => void;
  bankAccount: string;
  setBankAccount: (v: string) => void;
  accountName: string;
  setAccountName: (v: string) => void;
  phoneNumber: string;
  setPhoneNumber: (v: string) => void;
  provider: string;
  setProvider: (v: string) => void;
  simulationOutcome: "success" | "fail" | undefined;
  setSimulationOutcome: (v: "success" | "fail" | undefined) => void;
  simulationFailureCode: PaymentFailureCode | undefined;
  setSimulationFailureCode: (v: PaymentFailureCode | undefined) => void;
  isProcessing: boolean;
  isIntentProcessing: boolean;
  payLabel: string;
  onPay: () => void;
  onCancel: () => void;
  termsLabel?: string;
}

export function CheckoutForm({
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
  termsLabel = "By completing this payment, you agree to our Terms of Service",
}: CheckoutFormProps) {
  return (
    <div className="bg-card border border-border rounded-2xl shadow-sm p-6 sm:p-8">
      {showSimulation && (
        <div className="mb-6 bg-gold/10 border border-gold/30 rounded-xl p-4">
          <div className="flex items-center mb-3">
            <TestTube className="w-4.5 h-4.5 text-gold-foreground mr-2" />
            <span className="font-semibold text-sm text-gold-foreground">
              Test mode simulation
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Simulate outcome
              </label>
              <select
                value={simulationOutcome || ""}
                onChange={(e) =>
                  setSimulationOutcome(
                    e.target.value as "success" | "fail" | undefined,
                  )
                }
                disabled={isProcessing}
                className="w-full px-3.5 py-2.5 border border-input rounded-lg bg-surface-elevated text-sm text-foreground focus:ring-2 focus:ring-ring focus:outline-none"
              >
                <option value="">Random (default)</option>
                <option value="success">Force success</option>
                <option value="fail">Force failure</option>
              </select>
            </div>

            {simulationOutcome === "fail" && (
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">
                  Failure type
                </label>
                <select
                  value={simulationFailureCode || ""}
                  onChange={(e) =>
                    setSimulationFailureCode(
                      e.target.value as PaymentFailureCode,
                    )
                  }
                  className="w-full px-3.5 py-2.5 border border-input rounded-lg bg-surface-elevated text-sm text-foreground focus:ring-2 focus:ring-ring focus:outline-none"
                >
                  <option value="">Random failure</option>
                  <option value="insufficient_funds">Insufficient funds</option>
                  <option value="card_declined">Card declined</option>
                  <option value="invalid_card">Invalid card</option>
                  <option value="expired_card">Expired card</option>
                  <option value="fraud_suspected">Fraud suspected</option>
                  <option value="risk_blocked">Risk blocked</option>
                  <option value="gateway_error">Gateway error</option>
                  <option value="network_error">Network error</option>
                </select>
              </div>
            )}

            <div className="flex items-start text-xs text-gold-foreground/80 mt-2">
              <AlertCircle className="w-3.5 h-3.5 mr-1.5 shrink-0 mt-0.5" />
              <span>
                This is a test payment. No real money will be charged — use
                these controls to try success and failure scenarios.
              </span>
            </div>
          </div>
        </div>
      )}

      {isIntentProcessing && (
        <div className="mb-6 bg-secondary/8 border border-secondary/25 rounded-xl p-4">
          <div className="flex items-center">
            <Loader2 className="w-4.5 h-4.5 text-secondary mr-2 animate-spin" />
            <span className="font-medium text-sm text-foreground">
              Payment processing
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-1.5">
            Your payment is being processed. This may take a moment…
          </p>
        </div>
      )}

      <h2 className="font-display text-xl font-bold text-foreground mb-6">
        Payment method
      </h2>

      <div className="flex gap-1 mb-8 border-b border-border">
        <button
          onClick={() => setPaymentMethod("CARD")}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 text-sm font-medium transition ${
            paymentMethod === "CARD"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Card</span>
        </button>

        <button
          onClick={() => setPaymentMethod("BANK_TRANSFER")}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 text-sm font-medium transition ${
            paymentMethod === "BANK_TRANSFER"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Bank</span>
        </button>

        <button
          onClick={() => setPaymentMethod("WALLET")}
          className={`flex items-center gap-2 px-4 py-3 border-b-2 text-sm font-medium transition ${
            paymentMethod === "WALLET"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>Mobile money</span>
        </button>
      </div>

      {paymentMethod === "CARD" && (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              Cardholder name
            </label>
            <input
              type="text"
              value={cardholderName}
              onChange={(e) => setCardholderName(e.target.value)}
              placeholder="John Doe"
              className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              Card number
            </label>
            <input
              type="text"
              value={cardNumber}
              onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
              placeholder="1234 5678 9012 3456"
              maxLength={19}
              className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Expiry date
              </label>
              <input
                type="text"
                value={expiryDate}
                onChange={(e) =>
                  setExpiryDate(formatExpiryDate(e.target.value))
                }
                placeholder="MM/YY"
                maxLength={5}
                className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                CVV
              </label>
              <input
                type="text"
                value={cvv}
                onChange={(e) =>
                  setCvv(e.target.value.replace(/\D/g, "").slice(0, 3))
                }
                placeholder="123"
                maxLength={3}
                className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
              />
            </div>
          </div>
        </div>
      )}

      {paymentMethod === "BANK_TRANSFER" && (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              Account holder name
            </label>
            <input
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="John Doe"
              className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              Bank account number
            </label>
            <input
              type="text"
              value={bankAccount}
              onChange={(e) => setBankAccount(e.target.value)}
              placeholder="1234567890"
              className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
            />
          </div>

          <div className="bg-secondary/8 border border-secondary/20 rounded-lg p-4 text-sm text-foreground/80">
            Bank transfers may take 1–2 business days to process.
          </div>
        </div>
      )}

      {paymentMethod === "WALLET" && (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              Provider
            </label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
            >
              <option value="M-PESA">M-Pesa (Kenya)</option>
              <option value="MTN">MTN Mobile Money</option>
              <option value="AIRTEL">Airtel Money</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              Phone number
            </label>
            <input
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+254712345678"
              className="w-full px-4 py-3 border border-input rounded-lg bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
            />
          </div>

          <div className="bg-secondary/8 border border-secondary/20 rounded-lg p-4 text-sm text-foreground/80">
            You'll receive a prompt on your phone to authorize the payment.
          </div>
        </div>
      )}

      <button
        onClick={onPay}
        disabled={isProcessing || isIntentProcessing}
        className="w-full mt-8 bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-[15px] hover:bg-primary/92 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
      >
        {isProcessing ? (
          <>
            <Loader2 className="w-4.5 h-4.5 mr-2 animate-spin" />
            Processing…
          </>
        ) : isIntentProcessing ? (
          "Payment in progress…"
        ) : (
          payLabel
        )}
      </button>

      <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground mt-4">
        <ShieldCheck className="w-3.5 h-3.5" />
        <span>{termsLabel}</span>
      </div>

      <button
        onClick={onCancel}
        disabled={isProcessing}
        className="w-full text-center text-muted-foreground text-sm underline mt-3 disabled:opacity-50 hover:text-foreground transition-colors"
      >
        Cancel payment
      </button>
    </div>
  );
}
