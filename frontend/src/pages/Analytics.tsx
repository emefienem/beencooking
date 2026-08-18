import { useQuery } from "@tanstack/react-query";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import api from "../api/client";
import type { Analytics } from "@/types/index.types";
import {
  RefreshCw,
  TrendingUp,
  Receipt,
  Gauge,
  ShieldAlert,
} from "lucide-react";
import { useMerchant } from "@/context/AuthContext";
import { formatMoney } from "@/utils/helper";

const AnalyticsPage = () => {
  const merchant = useMerchant();
  const merchantId = merchant.id;
  const { data: analytics, isLoading: analyticsLoading } = useQuery({
    queryKey: ["analytics", merchantId],
    queryFn: () => api.getMerchantAnalytics(30),
    enabled: !!merchantId,
  });

  const { data: volumeStats, isLoading: volumeLoading } = useQuery({
    queryKey: ["transaction-volume", "daily"],
    queryFn: () => api.getTransactionVolume("daily"),
  });

  const { data: revenueBreakdown, isLoading: revenueLoading } = useQuery({
    queryKey: ["revenue-breakdown"],
    queryFn: () => api.getRevenueBreakdown(),
  });

  const { data: riskAnalytics, isLoading: riskLoading } = useQuery({
    queryKey: ["risk-analytics"],
    queryFn: () => api.getRiskAnalytics().then((res) => res.data.data),
  });

  const isLoading =
    analyticsLoading || volumeLoading || revenueLoading || riskLoading;

  const stats: Analytics["summary"] = analytics?.summary || {
    totalRevenue: 0,
    totalFees: 0,
    netRevenue: 0,
    transactionCount: 0,
    avgTransactionAmount: 0,
  };

  const dailyData =
    analytics?.daily?.map((d: any) => ({
      ...d,
      date: new Date(d.date).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
    })) ?? [];

  const volumeData = volumeStats ?? [];

  const revenueByMethod =
    revenueBreakdown?.map((r: any) => ({
      paymentMethod: r.paymentMethod,
      amount: Number(r._sum.amount),
    })) ?? [];

  const riskData =
    riskAnalytics?.map((r: any) => ({
      level: r.level,
      count: r.count,
      avgScore: r.avgScore,
    })) ?? [];

  // Uses the CSS custom properties already defined for chart colors —
  // keeps the palette consistent with the rest of the app instead of
  // hardcoded hex values.
  const CHART_COLORS = [
    "var(--chart-1)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
    "var(--chart-5)",
  ];

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <RefreshCw className="h-6 w-6 animate-spin text-secondary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Analytics
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Performance over the last 30 days.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          title="Total revenue"
          value={formatMoney(merchant.currency, stats.totalRevenue || 0)}
          icon={TrendingUp}
          accent="success"
        />
        <Stat
          title="Net revenue"
          value={formatMoney(merchant.currency, stats.netRevenue || 0)}
          icon={TrendingUp}
          accent="primary"
        />
        <Stat
          title="Transactions"
          value={(stats.transactionCount || 0).toLocaleString()}
          icon={Receipt}
          accent="secondary"
        />
        <Stat
          title="Avg. transaction"
          value={formatMoney(
            merchant.currency,
            stats.avgTransactionAmount || 0,
          )}
          icon={Gauge}
          accent="primary"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Revenue trend" subtitle="Daily gross revenue">
          {dailyData.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={dailyData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--secondary)"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Transaction volume"
          subtitle="Successful vs. failed, daily"
        >
          {volumeData.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={volumeData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                  vertical={false}
                />
                <XAxis
                  dataKey="time_bucket"
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="successful"
                  fill="var(--success)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="failed"
                  fill="var(--destructive)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Revenue by payment method"
          subtitle="Share of gross revenue"
        >
          {revenueByMethod.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={revenueByMethod}
                  dataKey="amount"
                  nameKey="paymentMethod"
                  outerRadius={95}
                  innerRadius={55}
                  paddingAngle={2}
                  label={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                >
                  {revenueByMethod.map((_: any, i: number) => (
                    <Cell
                      key={i}
                      fill={CHART_COLORS[i % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Risk distribution"
          subtitle="Transactions by risk level"
          icon={ShieldAlert}
        >
          {riskData.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={riskData} layout="vertical">
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="level"
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  width={70}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="count"
                  fill="var(--warning)"
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
    </div>
  );
};

function Stat({
  title,
  value,
  icon: Icon,
  accent,
}: {
  title: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  accent: "primary" | "secondary" | "success";
}) {
  const accents = {
    primary: "bg-primary/8 text-primary",
    secondary: "bg-secondary/12 text-secondary",
    success: "bg-success/12 text-success",
  };
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-foreground">
            {value}
          </p>
        </div>
        <div
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${accents[accent]}`}
        >
          <Icon className="h-4.5 w-4.5" />
        </div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  icon: Icon,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center gap-2">
        {Icon && (
          <div className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-accent-foreground">
            <Icon className="h-3.5 w-3.5" />
          </div>
        )}
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {subtitle && (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="flex h-70 items-center justify-center">
      <p className="text-sm text-muted-foreground">Not enough data yet</p>
    </div>
  );
}

export default AnalyticsPage;
