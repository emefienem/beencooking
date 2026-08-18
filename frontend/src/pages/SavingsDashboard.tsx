import { useQuery } from "@tanstack/react-query";
import {
  TrendingUp,
  Shield,
  CheckCircle2,
  DollarSign,
  Zap,
  Scale,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  Trophy,
} from "lucide-react";
import api from "../api/client";
import { formatMoney } from "@/utils/helper";
import { useMerchant } from "@/context/AuthContext";
import type { SavingsStats } from "@/types/index.types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";

function EstimatedBadge({ basis }: { basis?: string }) {
  const badge = (
    <Badge
      variant="outline"
      className="border-warning/25 bg-warning/10 text-[10px] font-semibold text-warning-foreground"
    >
      Estimated
    </Badge>
  );

  if (!basis) return badge;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{badge}</TooltipTrigger>
        <TooltipContent className="max-w-xs text-xs">{basis}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function StatCard({
  icon: Icon,
  accent,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  accent: "destructive" | "secondary" | "success" | "primary" | "warning";
  label: string;
  children: React.ReactNode;
}) {
  const accents = {
    destructive: "bg-destructive/12 text-destructive",
    secondary: "bg-secondary/12 text-secondary",
    success: "bg-success/12 text-success",
    primary: "bg-primary/8 text-primary",
    warning: "bg-warning/15 text-warning-foreground",
  };

  return (
    <Card className="rounded-2xl border-border">
      <CardContent className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <div
            className={`grid h-9 w-9 place-items-center rounded-lg ${accents[accent]}`}
          >
            <Icon className="h-4.5 w-4.5" />
          </div>
          <span className="text-sm font-semibold text-foreground">{label}</span>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

const SavingsDashboard = ({ timeRange = 30 }: { timeRange?: number }) => {
  const merchant = useMerchant();
  const { data: stats, isLoading } = useQuery<SavingsStats>({
    queryKey: ["savings-stats", merchant.id, timeRange],
    queryFn: () =>
      api.getSavingsStats({ days: timeRange }).then((res) => res.data.data),
  });

  if (isLoading) {
    return (
      <Card className="rounded-2xl border-border">
        <CardContent className="p-6">
          <Skeleton className="h-8 w-64" />
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-40 rounded-2xl" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!stats) return null;

  const { real, estimated } = stats;
  const currency = merchant.currency || "EUR";
  const isPositiveImprovement = estimated.successRateVsBenchmark.delta > 0;
  const totalResolvedDisputes =
    real.merchantWonDisputes.count + real.chargebacks.count;
  const hasResolvedDisputes = totalResolvedDisputes > 0;

  return (
    <Card className="overflow-hidden rounded-2xl border-border">
      <CardContent className="p-6">
        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary text-primary-foreground">
              <DollarSign className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-foreground">
                Savings &amp; protection
              </h3>
              <p className="text-sm text-muted-foreground">
                Last {timeRange} days &middot; real-time intelligence
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className="font-display text-3xl font-bold tabular-nums text-foreground">
              {formatMoney(currency, real.fraudPrevented.value)}
            </div>
            <div className="text-sm text-muted-foreground">
              Fraud prevented (confirmed)
            </div>
          </div>
        </div>

        {/* Main stats */}
        <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard icon={Shield} accent="destructive" label="Fraud blocked">
            <div className="mb-1 font-display text-2xl font-bold tabular-nums text-foreground">
              {formatMoney(currency, real.fraudPrevented.value)}
            </div>
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-destructive">
                {real.fraudPrevented.count} transactions
              </span>{" "}
              blocked
            </p>
            <div className="mt-3 flex items-center gap-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
              <span>
                Chargeback fees avoided:{" "}
                <span className="font-semibold text-destructive">
                  {formatMoney(
                    currency,
                    estimated.chargebackFeesAvoided.amount,
                  )}
                </span>
              </span>
              <EstimatedBadge basis={estimated.chargebackFeesAvoided.basis} />
            </div>
          </StatCard>

          <StatCard icon={Scale} accent="secondary" label="Dispute performance">
            <div className="mb-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold text-secondary">
                {real.disputeWinRate.toFixed(0)}%
              </span>
              <span className="text-sm text-muted-foreground">win rate</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {hasResolvedDisputes
                ? `${real.merchantWonDisputes.count} merchant won \u2022 ${real.chargebacks.count} customer won`
                : "No disputes in this period"}
            </p>
            <div className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
              Amount defended:{" "}
              <span className="font-semibold text-secondary">
                {formatMoney(currency, real.merchantWonDisputes.amount)}
              </span>
            </div>
          </StatCard>

          <StatCard icon={TrendingUp} accent="success" label="Success rate">
            <div className="mb-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold text-success">
                {real.transactions.successRate.toFixed(1)}%
              </span>
              <span
                className={`flex items-center text-sm font-semibold ${
                  isPositiveImprovement ? "text-success" : "text-destructive"
                }`}
              >
                {isPositiveImprovement ? (
                  <ArrowUpRight className="h-4 w-4" />
                ) : (
                  <ArrowDownRight className="h-4 w-4" />
                )}
                {estimated.successRateVsBenchmark.deltaFormatted}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>
                vs benchmark {estimated.successRateVsBenchmark.benchmarkRate}%
              </span>
              <EstimatedBadge basis={estimated.successRateVsBenchmark.basis} />
            </div>
            <div className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
              <span className="font-medium text-success">
                {real.transactions.total} total
              </span>{" "}
              transactions
            </div>
          </StatCard>
        </div>

        {/* Second row */}
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard icon={Zap} accent="primary" label="AI optimizations">
            <div className="mb-1 font-display text-2xl font-bold text-primary">
              {real.riskHandling.blockedCount +
                real.riskHandling.fastTrackedCount +
                real.riskHandling.reviewedApprovedCount}
            </div>
            <p className="text-xs text-muted-foreground">
              intelligent decisions
            </p>
            <div className="mt-3 space-y-1 text-xs text-muted-foreground">
              <div className="flex justify-between">
                <span>Blocked</span>
                <span className="font-semibold text-destructive">
                  {real.riskHandling.blockedCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Fast-tracked</span>
                <span className="font-semibold text-success">
                  {real.riskHandling.fastTrackedCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Reviewed &amp; approved</span>
                <span className="font-semibold text-warning-foreground">
                  {real.riskHandling.reviewedApprovedCount}
                </span>
              </div>
            </div>
          </StatCard>

          <StatCard
            icon={AlertTriangle}
            accent="warning"
            label="Dispute breakdown"
          >
            <div className="mb-2 flex justify-between">
              {[
                {
                  label: "Merchant won",
                  value: real.merchantWonDisputes.count,
                  cls: "text-success",
                },
                {
                  label: "Chargebacks",
                  value: real.chargebacks.count,
                  cls: "text-destructive",
                },
                {
                  label: "Open",
                  value: real.openDisputes.count,
                  cls: "text-warning-foreground",
                },
                {
                  label: "Total",
                  value: totalResolvedDisputes + real.openDisputes.count,
                  cls: "text-foreground",
                },
              ].map((item) => (
                <div key={item.label} className="text-center">
                  <div className={`font-display text-lg font-bold ${item.cls}`}>
                    {item.value}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-center text-xs text-muted-foreground">
              Outstanding amount{" "}
              <span className="font-semibold text-foreground">
                {formatMoney(currency, real.openDisputes.amount)}
              </span>
            </p>
          </StatCard>

          <StatCard icon={Trophy} accent="success" label="Recovery & savings">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  Retry recovery
                  <EstimatedBadge basis={estimated.retryRecovery.basis} />
                </span>
                <span className="font-semibold text-success">
                  {formatMoney(currency, estimated.retryRecovery.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  Chargeback fees avoided
                  <EstimatedBadge
                    basis={estimated.chargebackFeesAvoided.basis}
                  />
                </span>
                <span className="font-semibold text-success">
                  {formatMoney(
                    currency,
                    estimated.chargebackFeesAvoided.amount,
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-2 text-sm">
                <span className="text-muted-foreground">Merchant defended</span>
                <span className="font-display text-lg font-bold text-success">
                  {formatMoney(currency, real.merchantWonDisputes.amount)}
                </span>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Fraud prevented, disputes won, and estimated recovery are shown
              separately — they aren't added into one total.
            </p>
          </StatCard>
        </div>

        {/* Insight banner */}
        <div className="mb-4 rounded-xl border border-border bg-surface p-4">
          <div className="flex items-start gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/8 text-primary">
              <TrendingUp className="h-4.5 w-4.5" />
            </div>
            <div className="flex-1">
              <div className="mb-1 text-sm font-semibold text-foreground">
                EBINUM protection summary
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {isPositiveImprovement ? (
                  <>
                    Your success rate is{" "}
                    <span className="font-semibold text-success">
                      {estimated.successRateVsBenchmark.delta.toFixed(1)}%
                      higher
                    </span>{" "}
                    than the estimated industry benchmark. Our AI blocked{" "}
                    <span className="font-semibold text-destructive">
                      {real.fraudPrevented.count} fraudulent transactions
                    </span>{" "}
                    worth {formatMoney(currency, real.fraudPrevented.value)}.
                    You've defended{" "}
                    <span className="font-semibold text-secondary">
                      {real.merchantWonDisputes.count} disputes
                    </span>{" "}
                    worth{" "}
                    <span className="font-semibold text-success">
                      {formatMoney(currency, real.merchantWonDisputes.amount)}
                    </span>
                    .
                  </>
                ) : (
                  <>
                    EBINUM blocked{" "}
                    <span className="font-semibold text-destructive">
                      {real.fraudPrevented.count} suspicious transactions
                    </span>{" "}
                    worth {formatMoney(currency, real.fraudPrevented.value)},
                    protecting your business from potential chargebacks. With a{" "}
                    <span className="font-semibold text-secondary">
                      {real.disputeWinRate.toFixed(0)}% dispute win rate
                    </span>
                    , you've defended{" "}
                    <span className="font-semibold text-secondary">
                      {real.merchantWonDisputes.count} disputes
                    </span>{" "}
                    successfully.
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Comparison banner */}
        {isPositiveImprovement && (
          <div className="rounded-xl bg-success p-4 text-success-foreground">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-6 w-6 shrink-0" />
                <div>
                  <div className="font-display text-base font-bold">
                    Outperforming industry benchmark
                  </div>
                  <div className="text-sm opacity-90">
                    Accepting{" "}
                    <span className="font-semibold">
                      {estimated.successRateVsBenchmark.delta.toFixed(1)}% more
                    </span>{" "}
                    legitimate payments while defending{" "}
                    <span className="font-semibold">
                      {real.merchantWonDisputes.count} disputes
                    </span>{" "}
                    successfully.
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-2xl font-bold">
                  {estimated.successRateVsBenchmark.deltaFormatted}
                </div>
                <div className="text-xs opacity-90">vs. benchmark</div>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default SavingsDashboard;
