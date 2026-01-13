import { useEffect, useState } from "react";
import { api } from "../api/client";
import {
  Activity,
  AlertTriangle,
  RefreshCw,
  Shield,
  TrendingUp,
} from "lucide-react";

// interface SystemStatus {
//   maintenanceMode: boolean;
//   paymentsEnabled: boolean;
//   riskEngineEnabled: boolean;
//   webhooksEnabled: boolean;
// }

// interface SystemHealth {
//   systemStatus: SystemStatus;
//   uptime: number;
//   environment: "TEST" | "LIVE";
// }

const SystemToggle = ({
  label,
  description,
  enabled,
  loading,
  onToggle,
}: {
  label: string;
  description: string;
  enabled: boolean;
  loading?: boolean;
  onToggle: () => void;
}) => {
  return (
    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border">
      <div>
        <p className="font-medium text-gray-900">{label}</p>
        <p className="text-sm text-gray-500">{description}</p>
      </div>

      <button
        disabled={loading}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          enabled ? "bg-green-600" : "bg-gray-300"
        } ${loading ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            enabled ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
};

export const DashboardOverview = () => {
  const [health, setHealth] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState<
    "maintenance" | "payments" | "risk" | "webhooks" | null
  >(null);

  const loadHealth = async () => {
    try {
      const data = await api.getSystemHealth();
      setHealth(data);
    } catch (err) {
      console.error("Failed to load health:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  const toggleSystem = async (
    key: "maintenance" | "payments" | "risk" | "webhooks",
    current: boolean
  ) => {
    try {
      setToggling(key);

      if (key === "maintenance") {
        await api.toggleMaintenance(!current);
      }

      if (key === "payments") {
        await api.togglePayments(!current);
      }

      if (key === "risk") {
        await api.toggleRiskEngine(!current);
      }

      if (key === "webhooks") {
        await api.toggleWebhooks(!current);
      }

      await loadHealth();
    } catch (err) {
      console.error("Toggle failed:", err);
      alert("Failed to update system setting");
    } finally {
      setToggling(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!health)
    return <div className="p-6 text-red-600">Failed to load system status</div>;

  return (
    <div className="space-y-8 p-6">
      {/* Header */}
      System Status Cards
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-gray-600">
              Transactions Today
            </h3>
            <Activity className="w-5 h-5 text-blue-600" />
          </div>

          <p className="text-3xl font-bold text-gray-900">
            {health.transactions.today.toLocaleString()}
          </p>

          <p className="text-sm text-gray-500 mt-1">
            {health.transactions.last7Days.toLocaleString()} last 7 days
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-gray-600">Success Rate</h3>
            <TrendingUp className="w-5 h-5 text-green-600" />
          </div>
          <p className="text-3xl font-bold text-gray-900">
            {health.successRate.last24h}%
          </p>
          <p className="text-sm text-gray-500 mt-1">Last 24 hours</p>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-gray-600">High Risk</h3>
            <AlertTriangle className="w-5 h-5 text-orange-600" />
          </div>
          <p className="text-3xl font-bold text-gray-900">
            {health.riskMetrics.highRiskCount}
          </p>
          <p className="text-sm text-gray-500 mt-1">
            Flagged transactions (Last 24 hours)
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-gray-600">Fraud Blocked</h3>
            <Shield className="w-5 h-5 text-red-600" />
          </div>

          <p className="text-3xl font-bold text-gray-900">
            {health.riskMetrics.fraudBlocked}
          </p>

          <p className="text-sm text-gray-500 mt-1">
            ${(health.riskMetrics.fraudBlockedValue / 100).toFixed(2)} saved
            (Last 30 days)
          </p>
        </div>
      </div>
      <div>
        <h1 className="text-2xl font-bold text-gray-900">System Overview</h1>
        <p className="text-sm text-gray-500">
          Environment: {health.environment} • Uptime:
          {Math.floor(health.systemStatus.uptime / 3600)}h
          {Math.floor((health.systemStatus.uptime % 3600) / 60)}m
        </p>
      </div>
      {/* System Controls */}
      <div>
        <h2 className="text-xl font-bold text-gray-900 mb-6">
          System Controls
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SystemToggle
            label="Maintenance Mode"
            description="Disable merchant-facing services"
            enabled={health.systemStatus.maintenanceMode}
            loading={toggling === "maintenance"}
            onToggle={() =>
              toggleSystem("maintenance", health.systemStatus.maintenanceMode)
            }
          />

          <SystemToggle
            label="Payments"
            description="Transaction processing"
            enabled={health.systemStatus.paymentsEnabled}
            loading={toggling === "payments"}
            onToggle={() =>
              toggleSystem("payments", health.systemStatus.paymentsEnabled)
            }
          />

          <SystemToggle
            label="Risk Engine"
            description="Fraud detection and scoring"
            enabled={health.systemStatus.riskEngineEnabled}
            loading={toggling === "risk"}
            onToggle={() =>
              toggleSystem("risk", health.systemStatus.riskEngineEnabled)
            }
          />

          <SystemToggle
            label="Webhooks"
            description="Event notifications"
            enabled={health.systemStatus.webhooksEnabled}
            loading={toggling === "webhooks"}
            onToggle={() =>
              toggleSystem("webhooks", health.systemStatus.webhooksEnabled)
            }
          />
        </div>
      </div>
    </div>
  );
};
