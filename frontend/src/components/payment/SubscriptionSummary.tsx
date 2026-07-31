import { CheckCircle, Lock } from "lucide-react";
import { formatMoney } from "@/utils/helper";
import type { SubscriptionPlan } from "@/types/index.types";

interface SubscriptionSummaryProps {
  plan: SubscriptionPlan;
}

export function SubscriptionSummary({ plan }: SubscriptionSummaryProps) {
  const isTrial = Boolean(plan.trialPeriodDays && plan.trialPeriodDays > 0);

  return (
    <div className="bg-card border border-border rounded-2xl p-6 sticky top-8 shadow-sm">
      <div className="flex items-center justify-between mb-5">
        <h3 className="font-display text-lg font-semibold text-foreground">
          Subscription summary
        </h3>

        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-primary/10 text-primary">
          Recurring
        </span>
      </div>

      <div className="mb-6">
        <h4 className="font-display text-xl font-bold text-foreground">
          {plan.name}
        </h4>

        {plan.description && (
          <p className="text-sm text-muted-foreground mt-1">
            {plan.description}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-border bg-surface p-4 mb-5">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs text-muted-foreground">
              {isTrial
                ? `${plan.trialPeriodDays}-day free trial`
                : "Subscription"}
            </p>

            <p className="font-display text-2xl font-bold text-foreground mt-1 tabular-nums">
              {formatMoney(plan.currency, plan.amount)}
            </p>
          </div>

          <span className="text-sm text-muted-foreground mb-1">
            / {plan.interval.toLowerCase()}
          </span>
        </div>
      </div>

      {plan.features && plan.features.length > 0 && (
        <div className="mb-6">
          <p className="text-sm font-semibold text-foreground mb-3">
            What's included
          </p>

          <div className="space-y-2.5">
            {plan.features.map((feature) => (
              <div
                key={feature}
                className="flex items-start gap-2 text-sm text-muted-foreground"
              >
                <CheckCircle className="w-4 h-4 text-success shrink-0 mt-0.5" />

                <span>{feature}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="border-t border-border pt-4 space-y-3">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">
            {isTrial ? "Due today" : "Due today"}
          </span>

          <span className="font-semibold text-foreground">
            {isTrial
              ? plan.setupFee
                ? formatMoney(plan.currency, plan.setupFee)
                : formatMoney(plan.currency, 0)
              : formatMoney(plan.currency, plan.amount)}
          </span>
        </div>

        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Recurring</span>

          <span className="font-medium text-foreground">
            {formatMoney(plan.currency, plan.amount)} /{" "}
            {plan.interval.toLowerCase()}
          </span>
        </div>

        {isTrial && (
          <p className="text-xs text-muted-foreground pt-2">
            You won't be charged the subscription amount until your trial ends.
          </p>
        )}
      </div>

      <div className="border-t border-border pt-4 mt-4">
        <div className="flex items-center text-success text-xs font-medium">
          <Lock className="w-3.5 h-3.5 mr-1.5" />

          <span>Secured by EBINUM</span>
        </div>
      </div>
    </div>
  );
}
