import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../../api/client";
import type { BillingInterval, PaymentIntent } from "../../types/index.types";
import { useMerchant } from "@/context/AuthContext";
import { clearIdempotencyKey, getOrCreateIdempotencyKey } from "@/utils/helper";
import { Check, Copy, Link2, Loader2, RefreshCw } from "lucide-react";

type PaymentMode = "ONE_TIME" | "RECURRING";

type CreatePaymentData = {
  amount: number;
  currency: string;
  description?: string;
};

type CreateSubscriptionPlanData = {
  name: string;
  description?: string;
  amount: number;
  currency: string;
  interval: BillingInterval;
  trialPeriodDays?: number;
  setupFee?: number;
  features?: string[];
};

function CreatePaymentPage() {
  const merchant = useMerchant();
  const env = api.getEnvironment();

  const [paymentMode, setPaymentMode] = useState<PaymentMode>("ONE_TIME");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [description, setDescription] = useState("");
  const [planName, setPlanName] = useState("");
  const [interval, setInterval] = useState<BillingInterval>("MONTHLY");
  const [trialPeriodDays, setTrialPeriodDays] = useState("");
  const [setupFee, setSetupFee] = useState("");
  const [paymentLink, setPaymentLink] = useState("");
  const [merchantCurrencies, setMerchantCurrencies] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const STORAGE_KEY = "create-payment-intent";

  useEffect(() => {
    try {
      const curr = merchant.currency;

      setCurrency(curr);
      setMerchantCurrencies([curr]);
    } catch (err) {
      console.error("Failed to load merchant currency", err);
    }
  }, [merchant.currency, env]);

  const createMutation = useMutation<PaymentIntent, Error, CreatePaymentData>({
    mutationFn: async (data) => {
      const idempotencyKey = getOrCreateIdempotencyKey(STORAGE_KEY);
      const res = await api.createPaymentIntent(data, idempotencyKey);
      return res.data.data;
    },

    onSuccess: (result) => {
      clearIdempotencyKey(STORAGE_KEY);

      setPaymentLink(
        `${window.location.origin}/pay/${env}/${result.paymentIntentId}`,
      );

      toast.success("Payment link created!");
    },

    onError: (err: any) => {
      const message =
        err?.response?.data?.error ||
        err?.message ||
        "Failed to create payment link";

      toast.error(message);
    },
  });

  const createPlanMutation = useMutation<
    any,
    Error,
    CreateSubscriptionPlanData
  >({
    mutationFn: async (data) => {
      const res = await api.createSubscriptionPlan(data);
      return res.data.data;
    },

    onSuccess: (plan) => {
      setPaymentLink(`${window.location.origin}/subscribe/${env}/${plan.id}`);
      toast.success("Subscription plan created!");
    },

    onError: (err: any) => {
      const message =
        err?.response?.data?.error ||
        err?.message ||
        "Failed to create subscription plan";

      toast.error(message);
    },
  });

  const handleSubmit = () => {
    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (paymentMode === "RECURRING") {
      if (!planName.trim()) {
        toast.error("Please enter a plan name");
        return;
      }

      const parsedTrialDays = trialPeriodDays
        ? parseInt(trialPeriodDays, 10)
        : undefined;

      if (
        parsedTrialDays !== undefined &&
        (Number.isNaN(parsedTrialDays) || parsedTrialDays < 0)
      ) {
        toast.error("Please enter a valid trial period");
        return;
      }

      const parsedSetupFee = setupFee ? parseFloat(setupFee) : undefined;

      if (
        parsedSetupFee !== undefined &&
        (Number.isNaN(parsedSetupFee) || parsedSetupFee < 0)
      ) {
        toast.error("Please enter a valid setup fee");
        return;
      }

      createPlanMutation.mutate({
        name: planName.trim(),
        description: description.trim() || undefined,
        amount: parseFloat(amount),
        currency,
        interval,
        trialPeriodDays: parsedTrialDays,
        setupFee: parsedSetupFee,
      });

      return;
    }
    createMutation.mutate({
      amount: parseFloat(amount),
      currency,
      description: description.trim() || undefined,
    });
  };

  const copyLink = async () => {
    if (!paymentLink) return;

    await navigator.clipboard.writeText(paymentLink);

    setCopied(true);

    toast.success("Link copied!");

    setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  const isCreating = createMutation.isPending || createPlanMutation.isPending;

  const handleModeChange = (mode: PaymentMode) => {
    if (isCreating) return;

    setPaymentMode(mode);
    setPaymentLink("");
    setCopied(false);
  };

  return (
    <div className="flex items-start justify-center py-4 px-4">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-sm">
        <div className="px-8 pt-8 pb-6 border-b border-border text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-accent text-accent-foreground">
            {paymentMode === "RECURRING" ? (
              <RefreshCw className="h-5 w-5" />
            ) : (
              <Link2 className="h-5 w-5" />
            )}
          </div>

          <h2 className="font-display text-xl font-bold text-foreground">
            {paymentMode === "RECURRING"
              ? "Create a subscription plan"
              : "Create a payment link"}
          </h2>

          <p className="text-sm text-muted-foreground mt-1.5">
            {paymentMode === "RECURRING"
              ? "Create a recurring billing plan your customers can subscribe to."
              : "Generate a secure link your customer can pay from, in seconds."}
          </p>
        </div>

        <div className="px-8 py-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Payment type
            </label>

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface p-1 border border-border">
              <button
                type="button"
                onClick={() => handleModeChange("ONE_TIME")}
                disabled={isCreating}
                className={`rounded-lg px-4 py-2.5 text-sm font-medium transition-all ${
                  paymentMode === "ONE_TIME"
                    ? "bg-card text-foreground shadow-sm border border-border"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                One-time payment
              </button>

              <button
                type="button"
                onClick={() => handleModeChange("RECURRING")}
                disabled={isCreating}
                className={`rounded-lg px-4 py-2.5 text-sm font-medium transition-all ${
                  paymentMode === "RECURRING"
                    ? "bg-card text-foreground shadow-sm border border-border"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Recurring
              </button>
            </div>
          </div>

          {paymentMode === "RECURRING" && (
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Plan name
              </label>

              <input
                type="text"
                placeholder="e.g. Pro Monthly"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                className="w-full border border-input rounded-lg px-4 py-3 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              {paymentMode === "RECURRING" ? "Recurring amount" : "Amount"}
            </label>

            <div className="relative">
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full border border-input rounded-lg pl-4 pr-16 py-3 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
              />

              <span className="absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">
                {currency}
              </span>
            </div>

            {paymentMode === "RECURRING" && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                This amount will be charged according to the billing interval.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              Currency
            </label>

            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full border border-input rounded-lg px-4 py-3 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
            >
              {merchantCurrencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {paymentMode === "RECURRING" && (
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Billing interval
              </label>

              <select
                value={interval}
                onChange={(e) => setInterval(e.target.value as BillingInterval)}
                className="w-full border border-input rounded-lg px-4 py-3 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
          )}

          {paymentMode === "RECURRING" && (
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Trial period{" "}
                <span className="text-muted-foreground font-normal">
                  (optional)
                </span>
              </label>

              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="0"
                  value={trialPeriodDays}
                  onChange={(e) => setTrialPeriodDays(e.target.value)}
                  className="w-full border border-input rounded-lg px-4 py-3 pr-20 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                />

                <span className="absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">
                  days
                </span>
              </div>

              <p className="mt-1.5 text-xs text-muted-foreground">
                Leave empty if the customer should be charged immediately.
              </p>
            </div>
          )}

          {paymentMode === "RECURRING" && (
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Setup fee{" "}
                <span className="text-muted-foreground font-normal">
                  (optional)
                </span>
              </label>

              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={setupFee}
                  onChange={(e) => setSetupFee(e.target.value)}
                  className="w-full border border-input rounded-lg pl-4 pr-16 py-3 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
                />

                <span className="absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">
                  {currency}
                </span>
              </div>

              <p className="mt-1.5 text-xs text-muted-foreground">
                A one-time fee charged when the customer subscribes.
              </p>
            </div>
          )}

          {/* Description*/}
          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              Description{" "}
              <span className="text-muted-foreground font-normal">
                (optional)
              </span>
            </label>

            <textarea
              placeholder={
                paymentMode === "RECURRING"
                  ? "Describe what this subscription includes"
                  : "Payment for order #123"
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full border border-input rounded-lg px-4 py-3 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none resize-none transition-all"
            />
          </div>

          {/* Summary — recurring */}
          {paymentMode === "RECURRING" && amount && parseFloat(amount) > 0 && (
            <div className="rounded-xl border border-border bg-surface p-4 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Plan summary
              </p>

              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Price</span>

                <span className="font-semibold text-foreground">
                  {currency} {parseFloat(amount).toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Billing</span>

                <span className="font-medium text-foreground">
                  {interval.charAt(0) + interval.slice(1).toLowerCase()}
                </span>
              </div>

              {trialPeriodDays && parseInt(trialPeriodDays, 10) > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Trial</span>

                  <span className="font-medium text-foreground">
                    {trialPeriodDays} days
                  </span>
                </div>
              )}

              {setupFee && parseFloat(setupFee) > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Setup fee</span>

                  <span className="font-medium text-foreground">
                    {currency} {parseFloat(setupFee).toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Create button */}
          <button
            onClick={handleSubmit}
            disabled={isCreating}
            className={`w-full py-3 rounded-xl text-primary-foreground font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              isCreating
                ? "bg-primary/50 cursor-not-allowed"
                : "bg-primary hover:bg-primary/92"
            }`}
          >
            {isCreating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating…
              </>
            ) : paymentMode === "RECURRING" ? (
              "Create subscription plan"
            ) : (
              "Create payment link"
            )}
          </button>

          {/* Generated link */}
          {paymentLink && (
            <div className="mt-2 rounded-xl border border-success/25 bg-success/8 p-4">
              <p className="text-xs font-semibold text-success mb-2 uppercase tracking-wide">
                {paymentMode === "RECURRING"
                  ? "Subscription link ready"
                  : "Payment link ready"}
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={paymentLink}
                  readOnly
                  className="flex-1 border border-success/25 bg-surface-elevated rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none"
                />

                <button
                  onClick={copyLink}
                  className="shrink-0 bg-success text-success-foreground rounded-lg px-4 py-2.5 font-medium transition-colors hover:bg-success/90 flex items-center justify-center gap-1.5"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CreatePaymentPage;
