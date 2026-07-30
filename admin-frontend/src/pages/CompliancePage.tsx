import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, ShieldAlert } from "lucide-react";
import { api } from "../api/client";
import { RestrictedMerchantsTable } from "../components/RestrictedMerchantsTable";

export const CompliancePage = () => {
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadOverview();
  }, []);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const data = await api.getComplianceOverview();
      setOverview(data);
    } catch (err) {
      console.error("Failed to load compliance overview:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <ShieldAlert className="w-6 h-6 text-orange-600" />
          Compliance
        </h1>
      </div>

      {loading ? (
        <div className="flex justify-center items-center h-64">
          <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
        </div>
      ) : overview ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <StatCard label="Total Merchants" value={overview.totalMerchants} />
          <StatCard
            label="Restricted"
            value={overview.restrictedMerchants}
            tone="orange"
          />
          <StatCard
            label="Suspended"
            value={overview.suspendedMerchants}
            tone="red"
          />
          <StatCard
            label="Payouts Held"
            value={overview.payoutsHeldCount}
            tone="orange"
          />
          <StatCard
            label="Open Disputes"
            value={overview.merchantsWithOpenDisputes}
            tone="red"
          />
          <StatCard label="Flagged (7d)" value={overview.recentlyFlagged} />
        </div>
      ) : null}

      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-orange-600" />
          Restricted Merchants
        </h2>
        <RestrictedMerchantsTable />
      </div>
    </div>
  );
};

const TONE_STYLES: Record<string, string> = {
  default: "text-gray-900",
  orange: "text-orange-600",
  red: "text-red-600",
};

const StatCard = ({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number;
  tone?: string;
}) => (
  <div className="bg-white rounded-xl border border-gray-200 p-4">
    <p className="text-xs text-gray-500">{label}</p>
    <p className={`text-2xl font-bold mt-1 ${TONE_STYLES[tone]}`}>
      {value.toLocaleString()}
    </p>
  </div>
);
