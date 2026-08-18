import { useQuery } from "@tanstack/react-query";
import api from "../api/client";
import {
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  TrendingUp,
  Receipt,
  Gauge,
  ChevronRight,
} from "lucide-react";
import type { Analytics } from "../types/index.types";
import { useState } from "react";
import { formatMoney } from "@/utils/helper";
import { useMerchant } from "@/context/AuthContext";
import { Link } from "react-router-dom";

function DashboardPage() {
  const merchant = useMerchant();
  const merchantId = merchant.id;

  const { data: analytics } = useQuery<Analytics>({
    queryKey: ["analytics", merchantId],
    queryFn: () => api.getMerchantAnalytics(30),
    enabled: !!merchantId,
  });

  const stats: Analytics["summary"] = analytics?.summary || {
    totalRevenue: 0,
    totalFees: 0,
    netRevenue: 0,
    transactionCount: 0,
    avgTransactionAmount: 0,
  };

  const [filters] = useState({ limit: 5, offset: 0 });
  const environment = api.getEnvironment();
  const { data: transactions, isLoading: txLoading } = useQuery({
    queryKey: ["recent-transactions", merchantId, environment],
    queryFn: () =>
      api.getMerchantTransactions(filters).then((res) => res.transactions),
    enabled: !!merchantId,
  });

  return (
    <div className="space-y-6">
      {/* Balance hero */}
      <div className="relative overflow-hidden rounded-2xl bg-primary p-7 sm:p-8">
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-20"
          style={{
            background:
              "radial-gradient(circle, var(--secondary), transparent 70%)",
          }}
        />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-primary-foreground/60">
              <Wallet className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">
                Available balance
              </span>
              <span className="rounded-full bg-primary-foreground/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground/80">
                {environment}
              </span>
            </div>
            <p className="mt-2 font-display text-4xl font-bold tabular-nums text-primary-foreground sm:text-5xl">
              {formatMoney(merchant.currency, Number(merchant?.balance || 0))}
            </p>
          </div>

          <Link
            to="/dashboard/settings/payout"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary-foreground px-5 py-2.5 text-sm font-semibold text-primary transition hover:opacity-90"
          >
            Withdraw funds
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Stat grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Total revenue"
          value={formatMoney(
            merchant.currency,
            Number(stats?.totalRevenue || 0),
          )}
          icon={TrendingUp}
          accent="success"
          hint="Last 30 days"
        />
        <StatCard
          title="Transactions"
          value={(stats.transactionCount || 0).toLocaleString()}
          icon={Receipt}
          accent="primary"
          hint="Last 30 days"
        />
        <StatCard
          title="Avg. transaction"
          value={formatMoney(
            merchant.currency,
            Number(stats?.avgTransactionAmount || 0),
          )}
          icon={Gauge}
          accent="secondary"
          hint="Per successful payment"
        />
      </div>

      {/* Recent activity */}
      <div className="rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h3 className="font-display text-base font-semibold text-foreground">
            Recent activity
          </h3>
          <Link
            to="/dashboard/transactions"
            className="flex items-center gap-1 text-sm font-medium text-secondary hover:opacity-80"
          >
            View all
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {txLoading ? (
          <div className="divide-y divide-border">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between px-6 py-4"
              >
                <div className="space-y-2">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-muted" />
                  <div className="h-3 w-36 animate-pulse rounded bg-muted" />
                </div>
                <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
              </div>
            ))}
          </div>
        ) : transactions?.length ? (
          <ul className="divide-y divide-border">
            {transactions.map((tx) => {
              const isSucceeded = tx.status === "SUCCEEDED";
              const isFailed = tx.status === "FAILED";
              return (
                <li
                  key={tx.id}
                  className="flex items-center justify-between px-6 py-4 transition hover:bg-accent/40"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                        isSucceeded
                          ? "bg-success/12 text-success"
                          : isFailed
                            ? "bg-destructive/12 text-destructive"
                            : "bg-warning/15 text-warning-foreground"
                      }`}
                    >
                      {isFailed ? (
                        <ArrowDownRight className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {formatMoney(tx.currency, tx.amount)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {tx.paymentMethod} &middot;{" "}
                        {new Date(tx.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      isSucceeded
                        ? "bg-success/12 text-success"
                        : isFailed
                          ? "bg-destructive/12 text-destructive"
                          : "bg-warning/15 text-warning-foreground"
                    }`}
                  >
                    {tx.status}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-muted text-muted-foreground">
              <Receipt className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-foreground">
              No transactions yet
            </p>
            <p className="text-xs text-muted-foreground">
              Activity will show up here as customers pay you.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  icon: Icon,
  accent,
  hint,
}: {
  title: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  accent: "primary" | "secondary" | "success";
  hint?: string;
}) {
  const accents = {
    primary: "bg-primary/8 text-primary",
    secondary: "bg-secondary/12 text-secondary",
    success: "bg-success/12 text-success",
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5 transition hover:shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-foreground">
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <div
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${accents[accent]}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export default DashboardPage;
