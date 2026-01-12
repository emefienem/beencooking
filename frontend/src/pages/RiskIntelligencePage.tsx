import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Shield,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Filter,
} from "lucide-react";
import api from "../api/client";
import type {
  Merchant,
  RiskAnalyticsBucket,
  RiskLevel,
  Transaction,
} from "@/types/index.types";

interface RiskSignalSummary {
  factor: string;
  count: number;
}

const analyzeTopRiskSignals = (
  transactions: Transaction[]
): RiskSignalSummary[] => {
  const signalCount: Record<string, number> = {};

  transactions.forEach((tx) => {
    if (!tx.riskSignals || !Array.isArray(tx.riskSignals)) return;

    tx.riskSignals.forEach((signal: string) => {
      signalCount[signal] = (signalCount[signal] || 0) + 1;
    });
  });

  return Object.entries(signalCount)
    .map(([factor, count]) => ({ factor, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
};

interface RiskIntelligencePageProps {
  merchant: Merchant;
}

const RiskIntelligencePage: React.FC<RiskIntelligencePageProps> = ({
  merchant,
}) => {
  const merchantId = merchant.id;
  const environment = api.getEnvironment();

  const [timeRange, setTimeRange] = useState<number>(30);
  const [riskFilter, setRiskFilter] = useState<RiskLevel | "ALL">("ALL");

  const { data: riskAnalytics, isLoading } = useQuery<RiskAnalyticsBucket[]>({
    queryKey: ["risk-analytics"],
    queryFn: () => api.getRiskAnalytics().then((res) => res.data.data),
  });

  // console.log(riskAnalytics);

  const { data: recentTransactions = [] } = useQuery<Transaction[]>({
    queryKey: ["transactions-with-risk", merchantId, environment],
    queryFn: async () => {
      const res = await api.getMerchantTransactions({
        limit: 50,
        offset: 0,
      });
      return res.transactions.filter((tx: Transaction) => tx.riskScore);
    },
    enabled: !!merchantId,
  });

  console.log(recentTransactions);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    );
  }

  const totalTransactions = recentTransactions.length;

  const getCount = (level: RiskLevel) =>
    riskAnalytics?.find((r) => r.level === level)?.count ?? 0;

  const lowRiskCount = getCount("LOW");
  const highRiskCount = getCount("HIGH");
  const blockedCount = getCount("BLOCKED");

  const avgRiskScore =
    riskAnalytics && riskAnalytics.length
      ? riskAnalytics.reduce((sum, r) => sum + r.avgScore * r.count, 0) /
        riskAnalytics.reduce((sum, r) => sum + r.count, 0)
      : 0;

  const filteredTransactions = recentTransactions.filter((tx) => {
    if (riskFilter === "ALL") return true;
    return tx.riskLevel === riskFilter;
  });
  const blockedValue = blockedCount * 130; // avg transaction value
  const topSignals = analyzeTopRiskSignals(recentTransactions);

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Shield className="w-8 h-8 text-blue-600" />
            Risk Intelligence
          </h1>
          <p className="text-gray-600 mt-1">
            AI-powered fraud prevention and risk insights
          </p>
        </div>

        <select
          value={timeRange}
          onChange={(e) => setTimeRange(Number(e.target.value))}
          className="px-4 py-2 border rounded-lg"
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      {/* STATS */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <RiskStatCard
          title="Average Risk Score"
          value={Math.round(avgRiskScore)}
          subtitle="/ 100"
          icon={TrendingUp}
          color="blue"
        />

        <RiskStatCard
          title="Low Risk"
          value={lowRiskCount}
          subtitle={`${
            totalTransactions
              ? Math.round((lowRiskCount / totalTransactions) * 100)
              : 0
          }%`}
          icon={CheckCircle}
          color="green"
        />

        <RiskStatCard
          title="High Risk"
          value={highRiskCount}
          subtitle="Flagged for review"
          icon={AlertTriangle}
          color="orange"
        />

        <RiskStatCard
          title="Blocked"
          value={blockedCount}
          subtitle="Fraud prevented"
          icon={Shield}
          color="red"
        />
      </div>

      {/* FRAUD PREVENTION SUMMARY */}
      <div className="bg-red-50 border border-red-200 rounded-xl p-5">
        <div className="text-2xl font-bold text-red-900">
          €{blockedValue.toLocaleString()} fraud prevented
        </div>
        <div className="text-sm text-red-700 mt-1">
          {blockedCount} high-risk transactions blocked
        </div>
      </div>

      {/* TOP RISK SIGNALS */}
      <div className="bg-white rounded-xl shadow-lg border p-6">
        <h4 className="font-bold mb-4 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-orange-500" />
          Most Common Risk Signals
        </h4>

        {topSignals.length === 0 ? (
          <p className="text-sm text-gray-500">
            No significant risk patterns detected
          </p>
        ) : (
          <div className="space-y-2">
            {topSignals.map((signal) => (
              <div key={signal.factor} className="flex justify-between text-sm">
                <span className="capitalize text-gray-700">
                  {signal.factor.replace(/_/g, " ")}
                </span>
                <span className="font-semibold">
                  {signal.count} occurrences
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* TRANSACTIONS */}
      <div className="bg-white rounded-xl shadow-lg border">
        <div className="p-6 flex justify-between">
          <h3 className="font-bold">Transaction Risk Details</h3>

          <div className="flex gap-2 items-center">
            <Filter className="w-4 h-4 text-gray-500" />
            <select
              value={riskFilter}
              onChange={(e) =>
                setRiskFilter(e.target.value as RiskLevel | "ALL")
              }
              className="border rounded px-3 py-1.5"
            >
              <option value="ALL">All</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="BLOCKED">Blocked</option>
            </select>
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            No transactions found
          </div>
        ) : (
          <div className="divide-y">
            {filteredTransactions.map((tx) => (
              <div
                key={tx.id}
                className="p-4 flex justify-between items-center"
              >
                <div>
                  <div className="font-medium">
                    {tx.cardBrand} •••• {tx.cardLast4}
                  </div>
                  <div className="text-gray-500 text-sm">
                    {tx.amount} {tx.currency} • {tx.status}
                  </div>
                </div>
                <div className="text-sm font-semibold">
                  Risk: {tx.riskLevel} ({tx.riskScore})
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

interface RiskStatCardProps {
  title: string;
  value: number;
  subtitle: string;
  icon: React.ElementType;
  color: "blue" | "green" | "orange" | "red";
}

const RiskStatCard: React.FC<RiskStatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
}) => {
  const colors: Record<RiskStatCardProps["color"], string> = {
    blue: "bg-blue-100 text-blue-600",
    green: "bg-green-100 text-green-600",
    orange: "bg-orange-100 text-orange-600",
    red: "bg-red-100 text-red-600",
  };

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 border">
      <div
        className={`w-12 h-12 rounded-full flex items-center justify-center ${colors[color]}`}
      >
        <Icon className="w-6 h-6" />
      </div>
      <div className="mt-3 text-sm text-gray-600">{title}</div>
      <div className="text-3xl font-bold">{value}</div>
      <div className="text-xs text-gray-500">{subtitle}</div>
    </div>
  );
};

export default RiskIntelligencePage;
