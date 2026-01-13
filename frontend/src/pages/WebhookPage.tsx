import { useState, useEffect, useRef } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import api from "@/api/client";
import type { WebhookDelivery, WebhookStatus } from "@/types/index.types";
const AVAILABLE_EVENTS = [
  { value: "payment.intent.created", label: "Payment Intent Created" },
  { value: "payment.succeeded", label: "Payment Succeeded" },
  { value: "payment.failed", label: "Payment Failed" },
  { value: "payment.refunded", label: "Payment Refunded" },
  { value: "dispute.open", label: "Dispute Open" },
  { value: "dispute.won", label: "Dispute Won" },
  { value: "dispute.lost", label: "Dispute Lost" },
];

const WebhookManagement = () => {
  const [activeTab, setActiveTab] = useState("config");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Configuration state
  const [webhookUrl, setWebhookUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [verificationToken, setVerificationToken] = useState("");
  const [verificationInput, setVerificationInput] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);

  // deliveries state
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [selectedDelivery, setSelectedDelivery] =
    useState<WebhookDelivery | null>(null);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const autoRefreshRef = useRef<number | null>(null);

  const currentEnv = api.getEnvironment();

  useEffect(() => {
    if (activeTab === "deliveries") {
      loadDeliveries();

      // auto-refreshes every 30s
      autoRefreshRef.current = setInterval(() => {
        loadDeliveries();
      }, 30000);

      return () => {
        if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
      };
    }
  }, [activeTab]);

  const loadDeliveries = async () => {
    try {
      setLoading(true);
      const data = await api.getWebhookDeliveries(50);
      setDeliveries(data);
    } catch (err) {
      setError("Failed to load webhook deliveries");
    } finally {
      setLoading(false);
    }
  };

  const handleConfigure = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!webhookUrl || selectedEvents.length === 0) {
      setError("Please provide a webhook URL and select at least one event");
      return;
    }

    try {
      setLoading(true);
      setError("");
      setSuccess("");

      const response = await api.configureWebhook(webhookUrl, selectedEvents);
      setVerificationToken(response.data.data.verificationToken);
      setSuccess("Webhook configured! Please verify using the token below.");
    } catch (error: any) {
      setError(error.response?.data?.error || "Failed to configure webhook");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!verificationInput) {
      setError("Please enter the verification token");
      return;
    }

    try {
      setLoading(true);
      setError("");
      const response = await api.verifyWebhook(verificationInput);
      setWebhookSecret(response.data.data.secret);
      setVerificationToken("");
      setVerificationInput("");
      setSuccess("Webhook verified! Save your secret securely.");
    } catch (error: any) {
      setError(error.response?.data?.error || "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRotateSecret = async () => {
    if (
      !confirm(
        "Are you sure you want to rotate the webhook secret? The old secret will remain valid for 24 hours."
      )
    )
      return;

    try {
      setLoading(true);
      setError("");
      const response = await api.rotateWebhookSecret();
      setWebhookSecret(response.data.data.secret);
      setSuccess("Secret rotated successfully! Old secret valid for 24 hours.");
    } catch (error: any) {
      setError(error.response?.data?.error || "Failed to rotate secret");
    } finally {
      setLoading(false);
    }
  };

  const handleViewDelivery = async (deliveryId: string) => {
    try {
      setLoading(true);
      const delivery = await api.getWebhookDelivery(deliveryId);
      setSelectedDelivery(delivery);
      setShowDeliveryModal(true);
    } catch (err) {
      setError("Failed to load delivery details");
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (deliveryId: string) => {
    try {
      setLoading(true);
      await api.retryWebhook(deliveryId);

      // Optimistic UI update
      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === deliveryId
            ? { ...d, status: "RETRYING", attempts: d.attempts + 1 }
            : d
        )
      );

      setSuccess("Webhook retry initiated");
    } catch (err) {
      setError("Failed to retry webhook");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setSuccess("Copied to clipboard!");
    setTimeout(() => setSuccess(""), 2000);
  };

  const toggleEvent = (eventValue: string) => {
    setSelectedEvents((prev) =>
      prev.includes(eventValue)
        ? prev.filter((e) => e !== eventValue)
        : [...prev, eventValue]
    );
  };

  const getStatusBadge = (status: WebhookStatus) => {
    const styles = {
      SUCCEEDED: "bg-green-100 text-green-800",
      FAILED: "bg-red-100 text-red-800",
      PENDING: "bg-yellow-100 text-yellow-800",
      RETRYING: "bg-yellow-100 text-yellow-800",
    };
    return styles[status] ?? "bg-gray-100 text-gray-800";
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        {/* header */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            Webhook Management
          </h1>
          <p className="text-gray-600">
            Configure and monitor webhook deliveries for {currentEnv} mode
          </p>
        </div>

        {/* alerts */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-red-800">{error}</p>
            </div>
            <button
              onClick={() => setError("")}
              className="text-red-600 hover:text-red-800"
            >
              ×
            </button>
          </div>
        )}

        {success && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-green-800">{success}</p>
            </div>
            <button
              onClick={() => setSuccess("")}
              className="text-green-600 hover:text-green-800"
            >
              ×
            </button>
          </div>
        )}

        {/* tabs */}
        <div className="bg-white rounded-lg shadow-sm mb-6">
          <div className="border-b border-gray-200">
            <div className="flex gap-4 px-6">
              <button
                onClick={() => setActiveTab("config")}
                className={`py-4 px-2 border-b-2 font-medium transition-colors ${
                  activeTab === "config"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-600 hover:text-gray-900"
                }`}
              >
                Configuration
              </button>
              <button
                onClick={() => setActiveTab("deliveries")}
                className={`py-4 px-2 border-b-2 font-medium transition-colors ${
                  activeTab === "deliveries"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-600 hover:text-gray-900"
                }`}
              >
                Delivery History
              </button>
            </div>
          </div>

          {/* configuration tab */}
          {activeTab === "config" && (
            <div className="p-6 space-y-6">
              {/* configure webhook */}
              <div className="border-b border-gray-200 pb-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Configure Webhook Endpoint
                </h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Webhook URL
                    </label>
                    <input
                      type="url"
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      placeholder="https://api.example.com/webhooks"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Events to Subscribe
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {AVAILABLE_EVENTS.map((event) => (
                        <label
                          key={event.value}
                          className="flex items-center gap-2 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedEvents.includes(event.value)}
                            onChange={() => toggleEvent(event.value)}
                            className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                          />
                          <span className="text-sm text-gray-700">
                            {event.label}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      handleConfigure(e);
                    }}
                    disabled={loading}
                    className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                  >
                    {loading ? "Configuring..." : "Configure Webhook"}
                  </button>
                </div>
              </div>

              {/* verify Webhook */}
              {verificationToken && (
                <div className="border-b border-gray-200 pb-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Verify Webhook
                  </h3>
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                    <div className="flex gap-2 items-start">
                      <AlertTriangle className="w-5 h-5 text-yellow-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm text-yellow-800 mb-2">
                          Send this token to your webhook endpoint to verify
                          ownership:
                        </p>
                        <div className="flex items-center gap-2 bg-white rounded px-3 py-2">
                          <code className="flex-1 text-sm font-mono">
                            {verificationToken}
                          </code>
                          <button
                            onClick={() => copyToClipboard(verificationToken)}
                            className="text-gray-600 hover:text-gray-900"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Enter the token received at your endpoint
                      </label>
                      <input
                        type="text"
                        value={verificationInput}
                        onChange={(e) => setVerificationInput(e.target.value)}
                        placeholder="Verification token"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        handleVerify(e);
                      }}
                      disabled={loading}
                      className="w-full bg-green-600 text-white py-2 px-4 rounded-lg hover:bg-green-700 disabled:bg-gray-400 transition-colors"
                    >
                      {loading ? "Verifying..." : "Verify Webhook"}
                    </button>
                  </div>
                </div>
              )}

              {/* webhook Secret */}
              {webhookSecret && (
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Webhook Secret
                  </h3>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                    <p className="text-sm text-blue-800 mb-3">
                      Use this secret to verify webhook signatures. Store it
                      securely - it won't be shown again.
                    </p>
                    <div className="flex items-center gap-2 bg-white rounded px-3 py-2">
                      <code className="flex-1 text-sm font-mono">
                        {showSecret
                          ? webhookSecret
                          : `${webhookSecret.slice(0, 4)}${"•".repeat(
                              webhookSecret.length - 4
                            )}`}
                      </code>
                      <button
                        onClick={() => setShowSecret(!showSecret)}
                        className="text-gray-600 hover:text-gray-900"
                      >
                        {showSecret ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        onClick={() => copyToClipboard(webhookSecret)}
                        className="text-gray-600 hover:text-gray-900"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <button
                    onClick={handleRotateSecret}
                    disabled={loading}
                    className="flex items-center gap-2 text-orange-600 hover:text-orange-700 font-medium"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Rotate Secret
                  </button>
                </div>
              )}
            </div>
          )}

          {/* deliveries Tab */}
          {activeTab === "deliveries" && (
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Recent Deliveries
                </h3>
                <button
                  onClick={loadDeliveries}
                  disabled={loading}
                  className="flex items-center gap-2 text-blue-600 hover:text-blue-700 font-medium"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
                  />
                  Refresh
                </button>
              </div>

              {deliveries.length === 0 ? (
                <div className="text-center py-12">
                  <Clock className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p className="text-gray-600">No webhook deliveries yet</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="text-left py-3 px-4 text-xs font-medium text-gray-700 uppercase">
                          Event
                        </th>
                        <th className="text-left py-3 px-4 text-xs font-medium text-gray-700 uppercase">
                          Status
                        </th>
                        <th className="text-left py-3 px-4 text-xs font-medium text-gray-700 uppercase">
                          Attempts
                        </th>
                        <th className="text-left py-3 px-4 text-xs font-medium text-gray-700 uppercase">
                          Last Attempt
                        </th>
                        <th className="text-right py-3 px-4 text-xs font-medium text-gray-700 uppercase">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {deliveries.map((delivery) => (
                        <tr key={delivery.id} className="hover:bg-gray-50">
                          <td className="py-3 px-4">
                            <code className="text-sm font-mono text-gray-900">
                              {delivery.event}
                            </code>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusBadge(
                                delivery.status
                              )}`}
                            >
                              {delivery.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-600">
                            {delivery.attempts}{" "}
                            {delivery.attempts === 1 ? "attempt" : "attempts"}
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-600">
                            {new Date(delivery.lastAttemptAt).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => handleViewDelivery(delivery.id)}
                                className="text-blue-600 hover:text-blue-700"
                                title="View details"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </button>
                              {delivery.status === "FAILED" && (
                                <button
                                  onClick={() => handleRetry(delivery.id)}
                                  className="text-orange-600 hover:text-orange-700"
                                  title="Retry"
                                >
                                  <RefreshCw className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* delivery details modal */}
      {showDeliveryModal && selectedDelivery && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Delivery Details
                  </h3>
                  <code className="text-sm text-gray-600">
                    {selectedDelivery.id}
                  </code>
                </div>
                <button
                  onClick={() => setShowDeliveryModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-700">Event</p>
                  <code className="text-sm text-gray-900">
                    {selectedDelivery.event}
                  </code>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700">Status</p>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusBadge(
                      selectedDelivery.status
                    )}`}
                  >
                    {selectedDelivery.status}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700">
                    Status Code
                  </p>
                  <p className="text-sm text-gray-900">
                    {selectedDelivery.response.status || "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700">Attempts</p>
                  <p className="text-sm text-gray-900">
                    {selectedDelivery.attempts}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-gray-700 mb-2">
                  Payload
                </p>
                <pre className="bg-gray-50 rounded-lg p-4 text-xs overflow-x-auto">
                  {JSON.stringify(selectedDelivery.payload, null, 2)}
                </pre>
              </div>

              {selectedDelivery.response && (
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">
                    Response
                  </p>
                  <pre className="bg-gray-50 rounded-lg p-4 text-xs overflow-x-auto">
                    {JSON.stringify(selectedDelivery.response, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WebhookManagement;
