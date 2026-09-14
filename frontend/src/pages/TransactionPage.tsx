import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../api/client";
import { useState } from "react";
import { RefreshCw, RotateCcw, Shield, Zap } from "lucide-react";
import CreateRefundModal from "@/components/CreateRefundModal";
import { formatMoney } from "@/utils/helper";
import RiskIntelligenceDashboard from "../components/RiskIntelligenceDashboard";
import TransactionDetailModal from "@/components/TransactionDetailModal";
import { useMerchant } from "@/context/AuthContext";
import { ProviderBadge } from "@/components/ProviderBadge";

const TransactionsPage = () => {
  const merchant = useMerchant();
  const merchantId = merchant.id;
  const environment = api.getEnvironment();
  const queryClient = useQueryClient();

  const [refundTx, setRefundTx] = useState<any | null>(null);
  const [selectedTx, setSelectedTx] = useState<any | null>(null);

  const filters = {
    limit: 50,
    offset: 0,
  };

  const { data, isLoading } = useQuery({
    queryKey: ["transactions", merchantId, environment, filters],
    queryFn: async () => {
      const res = await api.getMerchantTransactions(filters);
      return res.transactions;
    },
    enabled: !!merchantId,
  });

  const statusColors: Record<string, string> = {
    SUCCEEDED: "bg-green-100 text-green-800",
    FAILED: "bg-red-100 text-red-800",
    CHARGEBACK: "bg-gray-100 text-gray-800",
    DISPUTED_OPEN: "bg-orange-100 text-orange-800",
    REFUNDED: "bg-purple-100 text-purple-800",
    PARTIALLY_REFUNDED: "bg-purple-200 text-purple-700",
  };

  const riskColors: Record<string, string> = {
    LOW: "bg-green-100 text-green-700",
    MEDIUM: "bg-yellow-100 text-yellow-700",
    HIGH: "bg-orange-100 text-orange-700",
    BLOCKED: "bg-red-100 text-red-700",
  };

  if (isLoading) {
    return (
      <div className="p-10 flex justify-center">
        <RefreshCw className="animate-spin w-6 h-6 text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow">
      {/* Header */}
      <div className="p-6 border-b">
        <h3 className="text-lg font-semibold">Transaction History</h3>
        <p className="text-sm text-gray-500">
          View all payment activity across all statuses
        </p>
      </div>
      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase">
                ID
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase">
                Amount
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase">
                Type
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase">
                Status
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase">
                Provider
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase">
                Method
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase">
                Risk
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase">
                Date
              </th>
              <th className="px-4 py-3 text-right font-medium text-gray-500 uppercase">
                Actions
              </th>
            </tr>
          </thead>

          <tbody className="bg-white divide-y divide-gray-200">
            {data?.map((tx: any) => {
              const refundedAmount = Number(tx.refundedAmount || 0);
              const amount = Number(tx.amount);

              const canRefund =
                tx.status === "SUCCEEDED" &&
                refundedAmount < amount &&
                !tx.dispute?.length;

              return (
                <tr key={tx.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">
                    {tx.id.slice(0, 8)}…
                  </td>

                  <td className="px-4 py-3 font-semibold">
                    {formatMoney(tx.currency, Number(tx.amount))}
                  </td>

                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        tx.paymentType === "RECURRING"
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {tx.paymentType === "RECURRING"
                        ? "Recurring"
                        : "One-time"}
                    </span>
                  </td>

                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        statusColors[tx.status] ?? "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {tx.status}
                    </span>
                  </td>

                  <td className="px-4 py-3">
                    <ProviderBadge provider={tx.provider} />
                  </td>

                  <td className="px-4 py-3">{tx.paymentMethod}</td>

                  <td className="px-4 py-3">
                    {tx.riskScore !== null ? (
                      <div className="flex items-center gap-2">
                        <span
                          className={` px-2 py-0.5 rounded text-xs cursor-pointer font-medium ${
                            riskColors[tx.riskLevel]
                          }`}
                          onClick={() => {
                            setSelectedTx(tx);
                          }}
                        >
                          {tx.riskScore}
                        </span>
                        {/* Add these badges */}
                        {tx.riskLevel === "LOW" && tx.riskScore < 30 && (
                          <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded flex items-center gap-1">
                            <Zap className="w-3 h-3" />
                            Fast-tracked
                          </span>
                        )}

                        {tx.riskLevel === "BLOCKED" && (
                          <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded flex items-center gap-1">
                            <Shield className="w-3 h-3" />
                            Fraud prevented
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-gray-600">
                    {new Date(tx.createdAt).toLocaleString()}
                  </td>

                  <td className="px-4 py-3 text-right">
                    {canRefund ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setRefundTx(tx);
                        }}
                        className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 text-sm"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Refund
                      </button>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}

            {!data?.length && (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-gray-500"
                >
                  No transactions found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {selectedTx && (
        <TransactionDetailModal
          transaction={selectedTx}
          onClose={() => setSelectedTx(null)}
        >
          <RiskIntelligenceDashboard riskAnalysis={selectedTx.riskAnalysis} />
        </TransactionDetailModal>
      )}
      {/* Refund Modal */}
      {refundTx && (
        <CreateRefundModal
          transaction={refundTx}
          onClose={() => setRefundTx(null)}
          onSuccess={() => {
            setRefundTx(null);
            queryClient.invalidateQueries({
              queryKey: ["transactions", merchantId, environment],
            });
          }}
        />
      )}
    </div>
  );
};

export default TransactionsPage;
