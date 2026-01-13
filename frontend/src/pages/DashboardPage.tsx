import { useQuery } from "@tanstack/react-query";
import api from "../api/client";
import { BarChart3, DollarSign, Receipt, TrendingUp } from "lucide-react";
import type { Analytics } from "../types/index.types";
import { useState } from "react";
import { formatMoney } from "@/utils/helper";
import { useMerchant } from "@/context/AuthContext";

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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Balance"
          value={formatMoney(merchant.currency, Number(merchant?.balance || 0))}
          icon={DollarSign}
          color="green"
        />
        <StatCard
          title="Total Revenue"
          value={formatMoney(
            merchant.currency,
            Number(stats?.totalRevenue || 0)
          )}
          icon={TrendingUp}
          color="blue"
        />
        <StatCard
          title="Transactions"
          value={stats.transactionCount || 0}
          icon={Receipt}
          color="purple"
        />
        <StatCard
          title="Avg Transaction"
          value={formatMoney(
            merchant.currency,
            Number(stats?.avgTransactionAmount || 0)
          )}
          icon={BarChart3}
          color="indigo"
        />
      </div>

      {/* Recent Activity */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4">Recent Activity</h3>

        {txLoading ? (
          <p className="text-gray-500">Loading transactions...</p>
        ) : transactions?.length ? (
          <ul className="divide-y">
            {transactions.map((tx) => (
              <li
                key={tx.id}
                className="py-3 flex items-center justify-between"
              >
                <div>
                  <p className="font-medium text-gray-900">
                    {formatMoney(tx.currency, tx.amount)}
                  </p>
                  <p className="text-sm text-gray-500">
                    {tx.paymentMethod} •{" "}
                    {new Date(tx.createdAt).toLocaleString()}
                  </p>
                </div>

                <span
                  className={`text-sm font-semibold ${
                    tx.status === "SUCCEEDED"
                      ? "text-green-600"
                      : tx.status === "FAILED"
                      ? "text-red-600"
                      : "text-yellow-600"
                  }`}
                >
                  {tx.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-gray-500">No recent transactions</p>
        )}
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  icon: Icon,
  color,
}: {
  title: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  color: "green" | "blue" | "purple" | "indigo";
}) {
  const colors = {
    green: "bg-green-100 text-green-600",
    blue: "bg-blue-100 text-blue-600",
    purple: "bg-purple-100 text-purple-600",
    indigo: "bg-indigo-100 text-indigo-600",
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-gray-600 text-sm">{title}</p>
          <p className="text-2xl font-bold mt-2">{value}</p>
        </div>
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center ${colors[color]}`}
        >
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </div>
  );
}

export default DashboardPage;
