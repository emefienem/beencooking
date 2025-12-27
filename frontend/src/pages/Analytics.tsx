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
  //   CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import api from "../api/client";
import type { Analytics } from "@/types/index.types";
import { RefreshCw } from "lucide-react";
import { formatMoney } from "@/utils/helper";

export default function AnalyticsPage({ merchant }: any) {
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

  if (isLoading) {
    return (
      <div className="p-10 flex justify-center">
        <RefreshCw className="animate-spin w-6 h-6 text-blue-600" />
      </div>
    );
  }

  /* ============================
     NORMALIZE BACKEND DATA
     ============================ */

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
      date: new Date(d.date).toLocaleDateString(),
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

  // const formatCurrency = (value = 0) =>
  //   new Intl.NumberFormat("en-NG", {
  //     style: "currency",
  //     currency: "NGN",
  //     maximumFractionDigits: 0,
  //   }).format(value);

  const COLORS = ["#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981"];

  /* ============================
     UI
     ============================ */

  return (
    <div className="min-h-screen bg-linear-to-br from-slate-950 via-indigo-950 to-slate-900">
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <h1 className="text-4xl font-bold text-white mb-8">
          Analytics Dashboard
        </h1>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Stat
            title="Total Revenue"
            value={formatMoney(stats.totalRevenue || 0)}
          />
          <Stat title="Net Revenue" value={formatMoney(stats.netRevenue)} />
          <Stat title="Transactions" value={stats.transactionCount} />
          <Stat
            title="Avg Transaction"
            value={formatMoney(stats.avgTransactionAmount)}
          />
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Revenue Trend */}
          <ChartCard title="Revenue Trend">
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={dailyData}>
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#6366f1"
                  strokeWidth={3}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Transaction Volume */}
          <ChartCard title="Transaction Volume">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={volumeData}>
                <XAxis dataKey="time_bucket" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="successful" fill="#10b981" />
                <Bar dataKey="failed" fill="#ef4444" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Revenue by Method */}
          <ChartCard title="Revenue by Payment Method">
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={revenueByMethod}
                  dataKey="amount"
                  nameKey="paymentMethod"
                  outerRadius={100}
                  label
                >
                  {revenueByMethod.map((_: any, i: any) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>

          {/* Risk Distribution */}
          <ChartCard title="Risk Distribution">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={riskData} layout="vertical">
                <XAxis type="number" />
                <YAxis type="category" dataKey="level" />
                <Tooltip />
                <Bar dataKey="count" fill="#f59e0b" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>
    </div>
  );
}

/* ============================
   SMALL COMPONENTS
   ============================ */

function Stat({ title, value }: { title: string; value: any }) {
  return (
    <div className="bg-slate-900/50 border border-indigo-500/20 rounded-xl p-6">
      <p className="text-indigo-300/60 text-sm">{title}</p>
      <p className="text-2xl font-bold text-white">{value}</p>
    </div>
  );
}

function ChartCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-slate-900/50 border border-indigo-500/20 rounded-xl p-6">
      <h3 className="text-white font-semibold mb-4">{title}</h3>
      {children}
    </div>
  );
}
