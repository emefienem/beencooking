// import { useMutation } from "@tanstack/react-query";
// import { useEffect, useState } from "react";
// import toast from "react-hot-toast";
// import api from "../../api/client";
// import type { BillingInterval, PaymentIntent } from "../../types/index.types";
// import { useMerchant } from "@/context/AuthContext";
// import { clearIdempotencyKey, getOrCreateIdempotencyKey } from "@/utils/helper";
// import { Check, Copy, Link2, Loader2 } from "lucide-react";

// type CreatePaymentData = {
//   amount: number;
//   currency: string;
//   description?: string;
// };

// function CreatePaymentPage() {
//   const merchant = useMerchant();
//   const env = api.getEnvironment();
//   const [amount, setAmount] = useState("");
//   const [currency, setCurrency] = useState("EUR");
//   const [description, setDescription] = useState("");
//   const [paymentLink, setPaymentLink] = useState("");
//   const [merchantCurrencies, setMerchantCurrencies] = useState<string[]>([]);
//   const [copied, setCopied] = useState(false);

//   type PaymentMode = "ONE_TIME" | "RECURRING";

//   const [paymentMode, setPaymentMode] = useState<PaymentMode>("ONE_TIME");
//   const [planName, setPlanName] = useState("");
//   const [interval, setInterval] = useState<BillingInterval>("MONTHLY");
//   const [trialPeriodDays, setTrialPeriodDays] = useState("");
//   const [setupFee, setSetupFee] = useState("");

//   useEffect(() => {
//     try {
//       // choose currency based on current environment
//       const curr = merchant.currency;
//       setCurrency(curr);
//       setMerchantCurrencies([curr]); // could be multiple currencies if needed
//     } catch (err: any) {
//       console.error("Failed to fetch merchant", err);
//     }
//   }, [env]);

//   const STORAGE_KEY = "create-payment-intent";
//     const PLAN_STORAGE_KEY = "create-subscription-plan";
//   const createMutation = useMutation<PaymentIntent, Error, CreatePaymentData>({
//     mutationFn: async (data) => {
//       const idempotencyKey = getOrCreateIdempotencyKey(STORAGE_KEY);
//       const res = await api.createPaymentIntent(data, idempotencyKey);
//       return res.data.data;
//     },
//     onSuccess: (result) => {
//       clearIdempotencyKey(STORAGE_KEY);
//       setPaymentLink(
//         `${window.location.origin}/pay/${env}/${result.paymentIntentId}`,
//       );
//       toast.success("Payment link created!");
//     },
//     onError: (err: any) => {
//       const message =
//         err?.response?.data?.error ||
//         err?.message ||
//         "Failed to create payment link";
//       toast.error(message);
//     },
//   });

// const createPlanMutation =
//   useMutation({
//     mutationFn: async (
//       data: CreateSubscriptionPlanData,
//     ) => {
//       const idempotencyKey = getOrCreateIdempotencyKey(PLAN_STORAGE_KEY);
//       const res =
//         await api.createSubscriptionPlan(
//           data,
//           idempotencyKey,
//         );

//       return res.data.data;
//     },

//     onSuccess: (plan) => {
//       clearIdempotencyKey(PLAN_STORAGE_KEY);

//       setPaymentLink(`${window.location.origin}/subscribe/${env}/${plan.id}`);
//       toast.success("Subscription plan created!");
//     },

//     onError: (err: any) => {
//       const message =
//         err?.response?.data?.error || err?.message || "Failed to create subscription plan";
//       toast.error(message);
//     },
//   });

//   const handleSubmit = () => {
//     if (!amount || parseFloat(amount) <= 0) {
//       toast.error("Please enter a valid amount");
//       return;
//     }

//       if (paymentMode === "RECURRING") {
//     if (!planName.trim()) {
//       toast.error("Please enter a plan name");
//       return;
//     }

//     createPlanMutation.mutate({
//       name: planName.trim(),
//       description,
//       amount: parseFloat(amount),
//       currency,
//       interval,
//       trialPeriodDays:
//         trialPeriodDays
//           ? parseInt(trialPeriodDays, 10)
//           : undefined,
//       setupFee:
//         setupFee
//           ? parseFloat(setupFee)
//           : undefined,
//     });

//     return;
//   }

//     createMutation.mutate({
//       amount: parseFloat(amount),
//       currency,
//       description,
//     });
//   };

//   const copyLink = () => {
//     navigator.clipboard.writeText(paymentLink);
//     setCopied(true);
//     toast.success("Link copied!");
//     setTimeout(() => setCopied(false), 2000);
//   };

//   return (
//     <div className="flex items-start justify-center py-4">
//       <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-sm">
//         <div className="px-8 pt-8 pb-6 border-b border-border text-center">
//           <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-accent text-accent-foreground">
//             <Link2 className="h-5 w-5" />
//           </div>
//           <h2 className="font-display text-xl font-bold text-foreground">
//             Create a payment link
//           </h2>
//           <p className="text-sm text-muted-foreground mt-1.5">
//             Generate a secure link your customer can pay from, in seconds.
//           </p>
//         </div>

//         <div className="px-8 py-6 space-y-4">
//           <div>
//             <label className="block text-sm font-medium text-foreground mb-1.5">
//               Amount
//             </label>
//             <div className="relative">
//               <input
//                 type="number"
//                 placeholder="0.00"
//                 value={amount}
//                 onChange={(e) => setAmount(e.target.value)}
//                 className="w-full border border-input rounded-lg pl-4 pr-16 py-3 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
//               />
//               <span className="absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">
//                 {currency}
//               </span>
//             </div>
//           </div>

//           <div>
//             <label className="block text-sm font-medium text-foreground mb-1.5">
//               Currency
//             </label>
//             <select
//               value={currency}
//               onChange={(e) => setCurrency(e.target.value)}
//               className="w-full border border-input rounded-lg px-4 py-3 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none transition-all"
//             >
//               {merchantCurrencies.map((c, i) => (
//                 <option key={i} value={c}>
//                   {c}
//                 </option>
//               ))}
//             </select>
//           </div>

//           <div>
//             <label className="block text-sm font-medium text-foreground mb-1.5">
//               Description{" "}
//               <span className="text-muted-foreground font-normal">
//                 (optional)
//               </span>
//             </label>
//             <textarea
//               placeholder="Payment for order #123"
//               value={description}
//               onChange={(e) => setDescription(e.target.value)}
//               rows={3}
//               className="w-full border border-input rounded-lg px-4 py-3 bg-surface text-foreground focus:ring-2 focus:ring-ring focus:border-transparent focus:outline-none resize-none transition-all"
//             />
//           </div>

//           <button
//             onClick={handleSubmit}
//             disabled={createMutation.isPending}
//             className={`w-full py-3 rounded-xl text-primary-foreground font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
//               createMutation.isPending
//                 ? "bg-primary/50 cursor-not-allowed"
//                 : "bg-primary hover:bg-primary/92"
//             }`}
//           >
//             {createMutation.isPending ? (
//               <>
//                 <Loader2 className="h-4 w-4 animate-spin" />
//                 Creating…
//               </>
//             ) : (
//               "Create payment link"
//             )}
//           </button>

//           {paymentLink && (
//             <div className="mt-2 rounded-xl border border-success/25 bg-success/8 p-4">
//               <p className="text-xs font-semibold text-success mb-2 uppercase tracking-wide">
//                 Link ready
//               </p>
//               <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
//                 <input
//                   type="text"
//                   value={paymentLink}
//                   readOnly
//                   className="flex-1 border border-success/25 bg-surface-elevated rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none"
//                 />
//                 <button
//                   onClick={copyLink}
//                   className="shrink-0 bg-success text-success-foreground rounded-lg px-4 py-2.5 font-medium transition-colors hover:bg-success/90 flex items-center justify-center gap-1.5"
//                 >
//                   {copied ? (
//                     <>
//                       <Check className="h-4 w-4" /> Copied
//                     </>
//                   ) : (
//                     <>
//                       <Copy className="h-4 w-4" /> Copy
//                     </>
//                   )}
//                 </button>
//               </div>
//             </div>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// }

// export default CreatePaymentPage;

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

  // Recurring fields
  const [planName, setPlanName] = useState("");
  const [interval, setInterval] = useState<BillingInterval>("MONTHLY");
  const [trialPeriodDays, setTrialPeriodDays] = useState("");
  const [setupFee, setSetupFee] = useState("");

  const [paymentLink, setPaymentLink] = useState("");
  const [merchantCurrencies, setMerchantCurrencies] = useState<string[]>([]);

  const [copied, setCopied] = useState(false);

  const STORAGE_KEY = "create-payment-intent";
  const PLAN_STORAGE_KEY = "create-subscription-plan";

  /*
   * ---------------------------------------------------------
   * Merchant currency
   * ---------------------------------------------------------
   */

  useEffect(() => {
    try {
      const curr = merchant.currency;

      setCurrency(curr);
      setMerchantCurrencies([curr]);
    } catch (err) {
      console.error("Failed to load merchant currency", err);
    }
  }, [merchant.currency, env]);

  /*
   * ---------------------------------------------------------
   * One-time payment mutation
   * ---------------------------------------------------------
   */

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

  /*
   * ---------------------------------------------------------
   * Recurring subscription plan mutation
   * ---------------------------------------------------------
   */

  const createPlanMutation = useMutation<
    any,
    Error,
    CreateSubscriptionPlanData
  >({
    mutationFn: async (data) => {
      const idempotencyKey = getOrCreateIdempotencyKey(PLAN_STORAGE_KEY);

      const res = await api.createSubscriptionPlan(data, idempotencyKey);

      return res.data.data;
    },

    onSuccess: (plan) => {
      clearIdempotencyKey(PLAN_STORAGE_KEY);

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

  /*
   * ---------------------------------------------------------
   * Submit
   * ---------------------------------------------------------
   */

  const handleSubmit = () => {
    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    /*
     * RECURRING
     */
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

    /*
     * ONE-TIME
     */
    createMutation.mutate({
      amount: parseFloat(amount),
      currency,
      description: description.trim() || undefined,
    });
  };

  /*
   * ---------------------------------------------------------
   * Copy link
   * ---------------------------------------------------------
   */

  const copyLink = async () => {
    if (!paymentLink) return;

    await navigator.clipboard.writeText(paymentLink);

    setCopied(true);

    toast.success("Link copied!");

    setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  /*
   * ---------------------------------------------------------
   * Loading state
   * ---------------------------------------------------------
   */

  const isCreating = createMutation.isPending || createPlanMutation.isPending;

  /*
   * ---------------------------------------------------------
   * Reset when switching modes
   * ---------------------------------------------------------
   */

  const handleModeChange = (mode: PaymentMode) => {
    if (isCreating) return;

    setPaymentMode(mode);
    setPaymentLink("");
    setCopied(false);
  };

  return (
    <div className="flex items-start justify-center py-4 px-4">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-sm">
        {/* -------------------------------------------------- */}
        {/* Header                                             */}
        {/* -------------------------------------------------- */}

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

        {/* -------------------------------------------------- */}
        {/* Body                                               */}
        {/* -------------------------------------------------- */}

        <div className="px-8 py-6 space-y-5">
          {/* ------------------------------------------------ */}
          {/* Payment mode                                    */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Plan name — recurring only                     */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Amount                                          */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Currency                                        */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Billing interval — recurring only              */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Trial period — recurring only                  */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Setup fee — recurring only                     */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Description                                     */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Summary — recurring                             */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Create button                                   */}
          {/* ------------------------------------------------ */}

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

          {/* ------------------------------------------------ */}
          {/* Generated link                                  */}
          {/* ------------------------------------------------ */}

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
