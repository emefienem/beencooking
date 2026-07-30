import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../api/client";
import { MerchantDrawer } from "./MerchantDrawer";

export const RestrictedMerchantsTable = () => {
  const [merchants, setMerchants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMerchantId, setSelectedMerchantId] = useState<string | null>(
    null,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.getRestrictedMerchants({ limit: 50 });
      setMerchants(data.merchants);
    } catch (err) {
      console.error("Failed to load restricted merchants:", err);
    } finally {
      setLoading(false);
    }
  };

  const openDrawer = (merchantId: string) => {
    setSelectedMerchantId(merchantId);
    setDrawerOpen(true);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-48">
        <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (merchants.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-500">
        No merchants currently on the compliance watchlist.
      </div>
    );
  }

  return (
    <>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Business
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Reason
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Txns Today
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Volume Today
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Chargeback Rate
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Payouts
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Flagged
                </th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {merchants.map((m) => (
                <tr key={m.merchantId} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {m.businessName}
                    <p className="text-xs text-gray-500">{m.businessCountry}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-600 max-w-xs truncate">
                    {m.flaggedReason || "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-900">
                    {m.transactionsToday}
                  </td>
                  <td className="px-4 py-3 text-gray-900">
                    ${m.volumeToday.toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        m.chargebackRate > 0.05
                          ? "text-red-600 font-medium"
                          : "text-gray-900"
                      }
                    >
                      {(m.chargebackRate * 100).toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {m.payoutsHeld ? (
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                        Held
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">
                        Normal
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {m.flaggedAt
                      ? new Date(m.flaggedAt).toLocaleDateString()
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => openDrawer(m.merchantId)}
                      className="text-indigo-600 hover:text-indigo-900 text-sm font-medium"
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <MerchantDrawer
        merchantId={selectedMerchantId}
        isOpen={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedMerchantId(null);
        }}
        onUpdate={load}
      />
    </>
  );
};
