import { QueryClient, useQuery } from "@tanstack/react-query";
import api from "../api/client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import CreateRefundModal from "@/components/CreateRefundModal";

function TransactionsPage({ merchant }: any) {
  const merchantId = merchant.id;
  const environment = api.getEnvironment();
  const [refundTx, setRefundTx] = useState<any | null>(null);
  const [filters] = useState({ limit: 50, offset: 0 });

  const { data, isLoading } = useQuery({
    queryKey: ["transactions", merchantId, environment],
    queryFn: () =>
      api.getMerchantTransactions(filters).then((res) => res.transactions),
    enabled: !!merchantId,
  });
  const queryClient = new QueryClient();

  const statusColors: Record<string, string> = {
    SUCCEEDED: "bg-green-100 text-green-800",
    FAILED: "bg-red-100 text-red-800",
    PENDING: "bg-yellow-100 text-yellow-800",
    PROCESSING: "bg-blue-100 text-blue-800",
    DISPUTED: "bg-orange-100 text-orange-800",
    REFUNDED: "bg-purple-100 text-purple-800",
    PARTIALLY_REFUNDED: "bg-purple-200 text-purple-600",
    CANCELLED: "bg-gray-100 text-gray-800",
  };

  if (isLoading)
    return (
      <div className="p-8 text-center text-gray-600">
        Loading transactions...
      </div>
    );

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="p-6 border-b">
        <h3 className="text-lg font-semibold">Transaction History</h3>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                ID
              </th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                Amount
              </th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                Status
              </th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                Method
              </th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                Date
              </th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {data?.map((tx) => (
              <tr key={tx.id} className="hover:bg-gray-50">
                <td className="px-4 py-2 text-sm font-mono">
                  {tx.id.slice(0, 8)}...
                </td>
                <td className="px-4 py-2 text-sm font-semibold">
                  ${tx.amount}
                </td>
                <td className="px-4 py-2 text-sm">
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${
                      statusColors[tx.status] || "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {tx.status}
                  </span>
                </td>
                <td className="px-4 py-2 text-sm">{tx.paymentMethod}</td>
                <td className="px-4 py-2 text-sm text-gray-600">
                  {new Date(tx.createdAt).toLocaleDateString()}
                </td>
                <td className="px-4 py-2 text-right">
                  {tx.status === "SUCCEEDED" &&
                  (tx.refundedAmount || 0) < tx.amount ? (
                    <button
                      onClick={() => setRefundTx(tx)}
                      className="flex items-center gap-1 text-blue-600 text-sm"
                    >
                      <RotateCcw className="w-4 h-4 cursor-pointer" /> Refund
                    </button>
                  ) : (
                    <span className="text-xs text-gray-400">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {refundTx && (
          <CreateRefundModal
            transaction={refundTx}
            onClose={() => setRefundTx(null)}
            onSuccess={() =>
              queryClient.invalidateQueries({ queryKey: ["transactions"] })
            }
          />
        )}
      </div>
    </div>
  );
}

export default TransactionsPage;
