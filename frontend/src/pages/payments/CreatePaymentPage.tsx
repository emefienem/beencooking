import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import api from "../../api/client";
import type {
  BillingInterval,
  PaymentIntent,
  Product,
} from "../../types/index.types";
import { useMerchant } from "@/context/AuthContext";
import { clearIdempotencyKey, getOrCreateIdempotencyKey } from "@/utils/helper";
import {
  Check,
  Copy,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  ArrowRight,
  Pencil,
} from "lucide-react";
import { SlideOver } from "@/components/SlideOver";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";

type PaymentMode = "ONE_TIME" | "RECURRING";

type CreatePaymentData = {
  amount: number;
  currency: string;
  description?: string;
  productPriceId?: string;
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
  productPriceId?: string;
};

const INTERVAL_LABEL: Record<BillingInterval, string> = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  YEARLY: "Yearly",
};

// shared sentinel — shadcn's Select can't take an empty-string value for an item
const CUSTOM_VALUE = "__custom__";

function CreatePaymentPage() {
  const merchant = useMerchant();
  const env = api.getEnvironment();

  const [paymentMode, setPaymentMode] = useState<PaymentMode>("ONE_TIME");
  const [drawerOpen, setDrawerOpen] = useState(false);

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
  const [selectedPriceId, setSelectedPriceId] = useState<string | null>(null);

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
      setDrawerOpen(false);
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

  const isCreating = createMutation.isPending || createPlanMutation.isPending;

  const handleModeChange = (mode: PaymentMode) => {
    if (isCreating) return;
    setPaymentMode(mode);
    setPaymentLink("");
    setCopied(false);
    setSelectedPriceId(null);
    if (mode === "RECURRING") setDrawerOpen(true);
  };

  const validateRecurringFields = (): boolean => {
    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return false;
    }
    if (!planName.trim()) {
      toast.error("Please enter a plan name");
      return false;
    }
    const parsedTrialDays = trialPeriodDays
      ? parseInt(trialPeriodDays, 10)
      : undefined;
    if (
      parsedTrialDays !== undefined &&
      (Number.isNaN(parsedTrialDays) || parsedTrialDays < 0)
    ) {
      toast.error("Please enter a valid trial period");
      return false;
    }
    const parsedSetupFee = setupFee ? parseFloat(setupFee) : undefined;
    if (
      parsedSetupFee !== undefined &&
      (Number.isNaN(parsedSetupFee) || parsedSetupFee < 0)
    ) {
      toast.error("Please enter a valid setup fee");
      return false;
    }
    return true;
  };

  const handleCreatePlan = () => {
    if (!validateRecurringFields()) return;

    const parsedTrialDays = trialPeriodDays
      ? parseInt(trialPeriodDays, 10)
      : undefined;
    const parsedSetupFee = setupFee ? parseFloat(setupFee) : undefined;

    createPlanMutation.mutate({
      name: planName.trim(),
      description: description.trim() || undefined,
      amount: parseFloat(amount),
      currency,
      interval,
      trialPeriodDays: parsedTrialDays,
      setupFee: parsedSetupFee,
      productPriceId: selectedPriceId ?? undefined,
    });
  };

  const handleCreateOneTime = () => {
    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    createMutation.mutate({
      amount: parseFloat(amount),
      currency,
      description: description.trim() || undefined,
      productPriceId: selectedPriceId ?? undefined,
    });
  };

  const copyLink = async () => {
    if (!paymentLink) return;
    await navigator.clipboard.writeText(paymentLink);
    setCopied(true);
    toast.success("Link copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  const { data: products } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: () => api.getProducts().then((r) => r.data.data),
  });

  const flatOneTimePrices =
    products?.flatMap((p) =>
      p.prices
        .filter((pr) => pr.type === "ONE_TIME" && pr.isActive)
        .map((pr) => ({ ...pr, productName: p.name })),
    ) ?? [];

  const flatRecurringPrices =
    products?.flatMap((p) =>
      p.prices
        .filter((pr) => pr.type === "RECURRING" && pr.isActive)
        .map((pr) => ({ ...pr, productName: p.name })),
    ) ?? [];

  const applyOneTimePrice = (priceId: string) => {
    if (priceId === CUSTOM_VALUE) {
      setSelectedPriceId(null);
      return;
    }
    setSelectedPriceId(priceId);
    const price = flatOneTimePrices.find((pr) => pr.id === priceId);
    if (price) {
      setAmount(String(price.amount));
      setDescription(price.productName);
    }
  };

  const applyRecurringPrice = (priceId: string) => {
    if (priceId === CUSTOM_VALUE) {
      setSelectedPriceId(null);
      return;
    }
    setSelectedPriceId(priceId);
    const price = flatRecurringPrices.find((pr) => pr.id === priceId);
    if (price) {
      setAmount(String(price.amount));
      setCurrency(price.currency);
      setPlanName(price.productName);
      if (price.interval) setInterval(price.interval as BillingInterval);
      if (price.trialPeriodDays != null)
        setTrialPeriodDays(String(price.trialPeriodDays));
      if (price.setupFee != null) setSetupFee(String(price.setupFee));
      setDescription("");
    }
  };

  return (
    <div className="w-full">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Create a payment
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Generate a link your customer can pay from, in seconds.
        </p>
      </div>

      <Card className="rounded-2xl border-border">
        <CardContent className="p-6">
          {/* Mode toggle */}
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface p-1">
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleModeChange("ONE_TIME")}
              disabled={isCreating}
              className={`justify-center gap-1.5 rounded-lg ${
                paymentMode === "ONE_TIME"
                  ? "border border-border bg-card text-foreground shadow-sm hover:bg-card"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              One-time
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleModeChange("RECURRING")}
              disabled={isCreating}
              className={`justify-center gap-1.5 rounded-lg ${
                paymentMode === "RECURRING"
                  ? "border border-border bg-card text-foreground shadow-sm hover:bg-card"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Recurring
            </Button>
          </div>

          {paymentMode === "ONE_TIME" ? (
            <div className="mt-5 space-y-4">
              <div>
                <Label className="mb-1.5">
                  Product{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <Select
                  value={selectedPriceId ?? CUSTOM_VALUE}
                  onValueChange={applyOneTimePrice}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Custom amount" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={CUSTOM_VALUE}>Custom amount</SelectItem>
                    {flatOneTimePrices.map((pr) => (
                      <SelectItem key={pr.id} value={pr.id}>
                        {pr.productName} — {pr.currency}{" "}
                        {Number(pr.amount).toFixed(2)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="mb-1.5">Amount</Label>
                <div className="relative">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="pr-16"
                  />
                  <span className="absolute inset-y-0 right-3.5 flex items-center text-sm text-muted-foreground">
                    {currency}
                  </span>
                </div>
              </div>

              <div>
                <Label className="mb-1.5">Currency</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {merchantCurrencies.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="mb-1.5">
                  Description{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <Textarea
                  placeholder="Payment for order #123"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  className="resize-none"
                />
              </div>

              <Button
                onClick={handleCreateOneTime}
                disabled={isCreating}
                className="w-full gap-2"
              >
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating…
                  </>
                ) : (
                  "Create payment link"
                )}
              </Button>
            </div>
          ) : (
            <div className="mt-5">
              {!paymentLink ? (
                <button
                  onClick={() => setDrawerOpen(true)}
                  className="flex w-full items-center justify-between rounded-xl border border-dashed border-border bg-surface px-4 py-4 text-left transition hover:border-secondary/50 hover:bg-accent/40"
                >
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {planName
                          ? planName
                          : "Configure your subscription plan"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {planName
                          ? "Tap to edit details"
                          : "Price, billing interval, trial, and more"}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {planName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {currency} {parseFloat(amount || "0").toFixed(2)} /{" "}
                      {INTERVAL_LABEL[interval].toLowerCase()}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDrawerOpen(true)}
                    className="gap-1.5 text-secondary hover:text-secondary"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Generated link — shared between both modes */}
          {paymentLink && (
            <div className="mt-4 rounded-xl border border-success/25 bg-success/8 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-success">
                {paymentMode === "RECURRING"
                  ? "Subscription link ready"
                  : "Payment link ready"}
              </p>
              <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                <Input
                  type="text"
                  value={paymentLink}
                  readOnly
                  className="flex-1 border-success/25 bg-surface-elevated"
                />
                <Button
                  onClick={copyLink}
                  className="shrink-0 gap-1.5 bg-success text-success-foreground hover:bg-success/90"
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
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recurring configuration slide-over */}
      <SlideOver
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Configure subscription plan"
        subtitle="Set the price, cadence, and optional extras"
        icon={RefreshCw}
        footer={
          <Button
            onClick={handleCreatePlan}
            disabled={isCreating}
            className="w-full gap-2"
          >
            {createPlanMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating…
              </>
            ) : (
              "Create subscription plan"
            )}
          </Button>
        }
      >
        <div className="space-y-4">
          <div>
            <Label className="mb-1.5">Plan name</Label>
            <Input
              type="text"
              placeholder="e.g. Pro Monthly"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
            />
          </div>

          <div>
            <Label className="mb-1.5">
              Product{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Select
              value={selectedPriceId ?? CUSTOM_VALUE}
              onValueChange={applyRecurringPrice}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Custom subscription plan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={CUSTOM_VALUE}>
                  Custom subscription plan
                </SelectItem>
                {flatRecurringPrices.map((pr) => (
                  <SelectItem key={pr.id} value={pr.id}>
                    {pr.productName} — {pr.currency}{" "}
                    {Number(pr.amount).toFixed(2)}
                    {pr.interval ? ` / ${pr.interval.toLowerCase()}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="mb-1.5">Recurring amount</Label>
            <div className="relative">
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pr-16"
              />
              <span className="absolute inset-y-0 right-3.5 flex items-center text-sm text-muted-foreground">
                {currency}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Charged automatically each billing cycle.
            </p>
          </div>

          <div>
            <Label className="mb-1.5">Currency</Label>
            <Select value={currency} onValueChange={setCurrency}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {merchantCurrencies.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="mb-1.5">Billing interval</Label>
            <Select
              value={interval}
              onValueChange={(v) => setInterval(v as BillingInterval)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(INTERVAL_LABEL) as BillingInterval[]).map(
                  (key) => (
                    <SelectItem key={key} value={key}>
                      {INTERVAL_LABEL[key]}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="mb-1.5">
              Trial period{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <div className="relative">
              <Input
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={trialPeriodDays}
                onChange={(e) => setTrialPeriodDays(e.target.value)}
                className="pr-20"
              />
              <span className="absolute inset-y-0 right-3.5 flex items-center text-sm text-muted-foreground">
                days
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Leave empty if the customer should be charged immediately.
            </p>
          </div>

          <div>
            <Label className="mb-1.5">
              Setup fee{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <div className="relative">
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={setupFee}
                onChange={(e) => setSetupFee(e.target.value)}
                className="pr-16"
              />
              <span className="absolute inset-y-0 right-3.5 flex items-center text-sm text-muted-foreground">
                {currency}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              A one-time fee charged when the customer subscribes.
            </p>
          </div>

          <div>
            <Label className="mb-1.5">
              Description{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Textarea
              placeholder="Describe what this subscription includes"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>

          {amount && parseFloat(amount) > 0 && (
            <div className="space-y-2 rounded-xl border border-border bg-surface p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Plan summary
              </p>
              <SummaryRow
                label="Price"
                value={`${currency} ${parseFloat(amount).toFixed(2)}`}
              />
              <SummaryRow label="Billing" value={INTERVAL_LABEL[interval]} />
              {trialPeriodDays && parseInt(trialPeriodDays, 10) > 0 && (
                <SummaryRow label="Trial" value={`${trialPeriodDays} days`} />
              )}
              {setupFee && parseFloat(setupFee) > 0 && (
                <SummaryRow
                  label="Setup fee"
                  value={`${currency} ${parseFloat(setupFee).toFixed(2)}`}
                />
              )}
            </div>
          )}
        </div>
      </SlideOver>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold text-foreground">{value}</span>
    </div>
  );
}

export default CreatePaymentPage;
