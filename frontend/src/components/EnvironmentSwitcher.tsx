import { useState, useEffect } from "react";
import api from "../api/client";
import { useQueryClient } from "@tanstack/react-query";

export default function EnvironmentSwitcher() {
  const queryClient = useQueryClient();

  const [environment, setEnvironment] = useState(api.getEnvironment());
  const [merchant, setMerchant] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadMerchant();
  }, []);

  const loadMerchant = async () => {
    try {
      const merchantData = await api.getMerchant();
      setMerchant(merchantData);

      // Update local environment state from API
      setEnvironment(api.getEnvironment());
    } catch (err) {
      console.error("Failed to load merchant:", err);
    }
  };

  const handleSwitch = async (newEnv: "test" | "live") => {
    if (newEnv === environment) return;

    setLoading(true);
    setError("");

    try {
      await api.setEnvironment(newEnv);
      setEnvironment(newEnv);

      queryClient.invalidateQueries();
    } catch (err: any) {
      setError(err.message || "Failed to switch environment");
      setLoading(false);
    }
  };

  const canUseLive = merchant?.canUseLive || false;
  const isVerified = merchant?.isVerified || false;
  const kycStatus = merchant?.kycStatus || "NOT_STARTED";

  return (
    <div className="relative">
      <div className="flex items-center gap-3 p-4 bg-white rounded-lg border-2 border-gray-200 shadow-sm">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-medium text-gray-700">
              Environment:
            </span>
            <span
              className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                environment === "live"
                  ? "bg-green-100 text-green-800 border border-green-300"
                  : "bg-blue-100 text-blue-800 border border-blue-300"
              }`}
            >
              {environment === "live" ? "🚀 LIVE MODE" : "🧪 TEST MODE"}
            </span>
          </div>
          <p className="text-xs text-gray-600">
            {environment === "live"
              ? "Processing real transactions with actual money"
              : "Using simulated payments (no real money)"}
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => handleSwitch("test")}
            disabled={loading || environment === "test"}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${
              environment === "test"
                ? "bg-blue-600 text-white shadow-md cursor-default"
                : "bg-white text-gray-700 border-2 border-gray-200 hover:border-blue-600 hover:text-blue-600"
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            🧪 Test
          </button>

          <button
            onClick={() => handleSwitch("live")}
            disabled={loading || environment === "live" || !canUseLive}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${
              environment === "live"
                ? "bg-green-600 text-white shadow-md cursor-default"
                : canUseLive
                ? "bg-white text-gray-700 border-2 border-gray-200 hover:border-green-600 hover:text-green-600"
                : "bg-gray-100 text-gray-400 border-2 border-gray-200 cursor-not-allowed"
            } disabled:opacity-50`}
            title={
              !canUseLive
                ? "Complete KYC verification to access live mode"
                : undefined
            }
          >
            🚀 Live
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-2 p-3 bg-red-50 border-l-4 border-red-400 rounded">
          <div className="flex items-center">
            <span className="text-red-600 text-xl mr-2">⚠️</span>
            <p className="text-sm text-red-700 font-medium">{error}</p>
          </div>
        </div>
      )}

      {!canUseLive && (
        <div className="mt-2 p-3 bg-yellow-50 border-l-4 border-yellow-400 rounded">
          <div className="flex items-start">
            <span className="text-yellow-600 text-xl mr-2">⚠️</span>
            <div>
              <p className="text-sm font-semibold text-yellow-800 mb-1">
                Live Mode Locked
              </p>
              <p className="text-xs text-yellow-700">
                {!isVerified && kycStatus !== "APPROVED"
                  ? "Complete KYC verification to process real payments. Until then, you can test your integration in test mode."
                  : "Your account is under review. Live mode will be available once approved."}
              </p>
              {kycStatus === "NOT_STARTED" && (
                <button className="mt-2 text-xs font-medium text-yellow-800 underline hover:text-yellow-900">
                  Start KYC Verification →
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {loading && (
        <div className="absolute inset-0 bg-white bg-opacity-75 rounded-lg flex items-center justify-center">
          <div className="flex items-center gap-2">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
            <span className="text-sm text-gray-600">Switching...</span>
          </div>
        </div>
      )}
    </div>
  );
}
