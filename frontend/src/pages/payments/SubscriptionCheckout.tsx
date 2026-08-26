import { Toaster } from "react-hot-toast";
import { ArrowLeft, Loader2, XCircle } from "lucide-react";
import { useParams } from "react-router-dom";

import { SubscriptionPaymentForm } from "@/components/payment/SubscriptionPaymentForm";
import { SubscriptionSummary } from "@/components/payment/SubscriptionSummary";
import { useSubscriptionCheckout } from "@/hooks/use-subscription-checkout";
import { StripeProvider } from "@/components/payment/StripeProvider";

function SubscriptionCheckoutInner() {
  const { env, planId } = useParams<{
    env: string;
    planId: string;
  }>();

  const {
    plan,
    loadingPlan,
    planError,
    environment,
    prepareSubscription,
    isPreparing,
    preparedSubscription,
    prepareError,
  } = useSubscriptionCheckout({
    planId,
    env,
  });

  if (!planId) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Invalid subscription link.</p>
      </div>
    );
  }

  if (env !== "test" && env !== "live") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Invalid subscription environment.</p>
      </div>
    );
  }

  if (loadingPlan) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-secondary" />
          <span className="text-[15px] text-muted-foreground">
            Loading subscription…
          </span>
        </div>
      </div>
    );
  }

  if (planError || !plan) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="bg-card border border-border rounded-2xl shadow-sm p-8 max-w-md text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-destructive/10">
            <XCircle className="w-7 h-7 text-destructive" />
          </div>

          <h2 className="font-display text-xl font-bold text-foreground mb-2">
            Subscription plan not found
          </h2>

          <p className="text-muted-foreground text-sm">
            This subscription link is invalid, inactive, or no longer available.
          </p>
        </div>
      </div>
    );
  }

  const isTrial = Boolean(plan.trialPeriodDays && plan.trialPeriodDays > 0);

  return (
    <div className="min-h-screen bg-background py-8 px-4">
      <Toaster position="top-right" />

      <div className="max-w-4xl mx-auto">
        <button
          type="button"
          onClick={() => window.history.back()}
          className="flex items-center text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back
        </button>

        <div className="grid md:grid-cols-5 gap-6">
          <div className="md:col-span-2">
            <SubscriptionSummary plan={plan} />
          </div>

          <div className="md:col-span-3">
            <SubscriptionPaymentForm
              plan={plan}
              environment={environment}
              isTrial={isTrial}
              prepareSubscription={prepareSubscription}
              isPreparing={isPreparing}
              preparedSubscription={preparedSubscription}
              prepareError={prepareError}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function SubscriptionCheckout() {
  const { env } = useParams<{ env: string }>();

  return (
    <StripeProvider env={env}>
      <SubscriptionCheckoutInner />
    </StripeProvider>
  );
}

export default SubscriptionCheckout;
