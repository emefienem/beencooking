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
  X,
} from "lucide-react";
import api from "@/api/client";
import type { WebhookDelivery, WebhookStatus } from "@/types/index.types";

const AVAILABLE_EVENTS = [
  { value: "payment.intent.created", label: "Payment Intent Created" },
  { value: "payment.succeeded", label: "Payment Succeeded" },
  { value: "payment.failed", label: "Payment Failed" },
  { value: "payment.cancelled", label: "Payment Cancelled" },
  { value: "payment.refunded", label: "Payment Refunded" },
  { value: "dispute.opened", label: "Dispute Opened" },
  { value: "dispute.won", label: "Dispute Won" },
  { value: "dispute.lost", label: "Dispute Lost" },
];

const EVENT_LABELS: Record<string, string> = Object.fromEntries(
  AVAILABLE_EVENTS.map((e) => [e.value, e.label]),
);

const WEBHOOK_SUFFIX = "/ebinum";

/** Strips a trailing /ebinum so an already-configured URL can be re-edited
 *  as its base without double-appending the suffix on re-submit. */
function stripSuffix(url: string): string {
  return url.endsWith(WEBHOOK_SUFFIX)
    ? url.slice(0, -WEBHOOK_SUFFIX.length)
    : url;
}

function buildFinalUrl(base: string): string {
  const trimmed = base.trim().replace(/\/+$/, "");
  return `${trimmed}${WEBHOOK_SUFFIX}`;
}

const statusBadgeClasses: Record<string, string> = {
  SUCCEEDED: "bg-success/12 text-success",
  FAILED: "bg-destructive/12 text-destructive",
  PENDING: "bg-warning/15 text-warning-foreground",
  RETRYING: "bg-warning/15 text-warning-foreground",
};

const WebhookManagement = () => {
  const [activeTab, setActiveTab] = useState("config");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [configUrl, setConfigUrl] = useState<string | null>(null);
  const [configVerified, setConfigVerified] = useState(false);
  const [configEvents, setConfigEvents] = useState<string[]>([]);
  const [configLoaded, setConfigLoaded] = useState(false);

  // Form state
  const [webhookUrlBase, setWebhookUrlBase] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [verificationToken, setVerificationToken] = useState("");
  const [verificationInput, setVerificationInput] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);

  // Deliveries state
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [selectedDelivery, setSelectedDelivery] =
    useState<WebhookDelivery | null>(null);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const autoRefreshRef = useRef<number | null>(null);

  const currentEnv = api.getEnvironment();

  const loadConfig = async () => {
    try {
      const cfg = await api.getWebhookConfig();
      setConfigUrl(cfg.url);
      setConfigVerified(cfg.verified);
      setConfigEvents(cfg.events ?? []);
      if (cfg.url) setWebhookUrlBase(stripSuffix(cfg.url));
      if (cfg.events) setSelectedEvents(cfg.events);
    } catch {
      // no existing config yet — not an error state, just nothing configured
    } finally {
      setConfigLoaded(true);
    }
  };

  useEffect(() => {
    loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentEnv]);

  useEffect(() => {
    if (activeTab === "deliveries") {
      loadDeliveries();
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
    } catch {
      setError("Failed to load webhook deliveries");
    } finally {
      setLoading(false);
    }
  };

  const finalUrl = webhookUrlBase.trim() ? buildFinalUrl(webhookUrlBase) : "";

  const handleConfigure = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!webhookUrlBase || selectedEvents.length === 0) {
      setError("Please provide a webhook URL and select at least one event");
      return;
    }

    try {
      setLoading(true);
      setError("");
      setSuccess("");

      const response = await api.configureWebhook(finalUrl, selectedEvents);
      setVerificationToken(response.data.data.verificationToken);
      setSuccess("Webhook configured! Please verify using the token below.");
      await loadConfig();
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
      await loadConfig();
    } catch (error: any) {
      setError(error.response?.data?.error || "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRotateSecret = async () => {
    if (
      !confirm(
        "Are you sure you want to rotate the webhook secret? The old secret will remain valid for 24 hours.",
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
    } catch {
      setError("Failed to load delivery details");
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (deliveryId: string) => {
    try {
      setLoading(true);
      await api.retryWebhook(deliveryId);
      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === deliveryId
            ? {
                ...d,
                status: "RETRYING" as WebhookStatus,
                attempts: d.attempts + 1,
              }
            : d,
        ),
      );
      setSuccess("Webhook retry initiated");
    } catch {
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
        : [...prev, eventValue],
    );
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="bg-card border border-border rounded-2xl p-6 mb-6">
          <h1 className="font-display text-2xl font-bold text-foreground mb-1">
            Webhook management
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure and monitor webhook deliveries for{" "}
            <span className="font-medium text-foreground">{currentEnv}</span>{" "}
            mode
          </p>
        </div>

        {/* Alerts */}
        {error && (
          <div className="bg-destructive/8 border border-destructive/20 rounded-xl p-4 mb-6 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
            <p className="flex-1 text-sm text-destructive/90">{error}</p>
            <button
              onClick={() => setError("")}
              className="text-destructive hover:opacity-70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {success && (
          <div className="bg-success/10 border border-success/20 rounded-xl p-4 mb-6 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" />
            <p className="flex-1 text-sm text-success">{success}</p>
            <button
              onClick={() => setSuccess("")}
              className="text-success hover:opacity-70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="bg-card border border-border rounded-2xl">
          <div className="border-b border-border">
            <div className="flex gap-2 px-6">
              {[
                { id: "config", label: "Configuration" },
                { id: "deliveries", label: "Delivery History" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-4 px-2 border-b-2 text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* CONFIG TAB */}
          {activeTab === "config" && (
            <div className="p-6 space-y-6">
              {/* Currently subscribed — only shown once we know there IS a config */}
              {configLoaded && configUrl && (
                <div className="bg-surface border border-border rounded-xl p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-display text-sm font-semibold text-foreground">
                      Current configuration
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        configVerified
                          ? "bg-success/12 text-success"
                          : "bg-warning/15 text-warning-foreground"
                      }`}
                    >
                      {configVerified ? "Verified" : "Pending verification"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 bg-card border border-border rounded-lg px-3 py-2 mb-4">
                    <code className="flex-1 text-xs font-mono text-foreground truncate">
                      {configUrl}
                    </code>
                    <button
                      onClick={() => copyToClipboard(configUrl)}
                      className="text-muted-foreground hover:text-foreground shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-xs text-muted-foreground mb-2">
                    Subscribed events
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {configEvents.length === 0 ? (
                      <span className="text-xs text-muted-foreground">
                        No events subscribed
                      </span>
                    ) : (
                      configEvents.map((ev) => (
                        <span
                          key={ev}
                          className="px-2.5 py-1 rounded-full text-xs font-medium bg-accent text-accent-foreground font-mono"
                        >
                          {EVENT_LABELS[ev] ?? ev}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Configure endpoint */}
              <div className="border-b border-border pb-6">
                <h3 className="font-display text-base font-semibold text-foreground mb-4">
                  {configUrl
                    ? "Update webhook endpoint"
                    : "Configure webhook endpoint"}
                </h3>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Your endpoint base URL
                    </label>
                    <input
                      type="url"
                      value={webhookUrlBase}
                      onChange={(e) => setWebhookUrlBase(e.target.value)}
                      placeholder="https://api.example.com"
                      className="w-full px-4 py-2.5 border border-border rounded-lg bg-card text-foreground focus:ring-2 focus:ring-ring focus:border-transparent outline-none"
                    />
                    <p className="text-xs text-muted-foreground mt-1.5 font-mono">
                      EBINUM will POST events to:{" "}
                      <span className="text-foreground">
                        {finalUrl || `${WEBHOOK_SUFFIX} appended automatically`}
                      </span>
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Events to subscribe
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
                            className="w-4 h-4 rounded border-border text-primary focus:ring-ring"
                          />
                          <span className="text-sm text-foreground">
                            {event.label}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={handleConfigure}
                    disabled={loading}
                    className="w-full bg-primary text-primary-foreground py-2.5 px-4 rounded-lg font-semibold text-sm hover:bg-primary/92 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {loading
                      ? "Configuring…"
                      : configUrl
                        ? "Update webhook"
                        : "Configure webhook"}
                  </button>
                </div>
              </div>

              {/* Verify */}
              {verificationToken && (
                <div className="border-b border-border pb-6">
                  <h3 className="font-display text-base font-semibold text-foreground mb-4">
                    Verify webhook
                  </h3>
                  <div className="bg-warning/10 border border-warning/25 rounded-xl p-4 mb-4">
                    <div className="flex gap-2 items-start">
                      <AlertTriangle className="w-5 h-5 text-warning-foreground shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-sm text-warning-foreground mb-2">
                          Send this token to your webhook endpoint to verify
                          ownership:
                        </p>
                        <div className="flex items-center gap-2 bg-card border border-border rounded-lg px-3 py-2">
                          <code className="flex-1 text-sm font-mono text-foreground">
                            {verificationToken}
                          </code>
                          <button
                            onClick={() => copyToClipboard(verificationToken)}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">
                        Enter the token received at your endpoint
                      </label>
                      <input
                        type="text"
                        value={verificationInput}
                        onChange={(e) => setVerificationInput(e.target.value)}
                        placeholder="Verification token"
                        className="w-full px-4 py-2.5 border border-border rounded-lg bg-card text-foreground focus:ring-2 focus:ring-ring focus:border-transparent outline-none"
                      />
                    </div>

                    <button
                      onClick={handleVerify}
                      disabled={loading}
                      className="w-full bg-success text-success-foreground py-2.5 px-4 rounded-lg font-semibold text-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
                    >
                      {loading ? "Verifying…" : "Verify webhook"}
                    </button>
                  </div>
                </div>
              )}

              {/* Secret */}
              {webhookSecret && (
                <div>
                  <h3 className="font-display text-base font-semibold text-foreground mb-4">
                    Webhook secret
                  </h3>
                  <div className="bg-accent border border-border rounded-xl p-4 mb-4">
                    <p className="text-sm text-accent-foreground mb-3">
                      Use this secret to verify webhook signatures. Store it
                      securely — it won't be shown again.
                    </p>
                    <div className="flex items-center gap-2 bg-card border border-border rounded-lg px-3 py-2">
                      <code className="flex-1 text-sm font-mono text-foreground">
                        {showSecret
                          ? webhookSecret
                          : `${webhookSecret.slice(0, 4)}${"•".repeat(
                              webhookSecret.length - 4,
                            )}`}
                      </code>
                      <button
                        onClick={() => setShowSecret(!showSecret)}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        {showSecret ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        onClick={() => copyToClipboard(webhookSecret)}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <button
                    onClick={handleRotateSecret}
                    disabled={loading}
                    className="flex items-center gap-2 text-sm font-medium text-warning-foreground hover:opacity-80"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Rotate secret
                  </button>
                </div>
              )}
            </div>
          )}

          {/* DELIVERIES TAB */}
          {activeTab === "deliveries" && (
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-display text-base font-semibold text-foreground">
                  Recent deliveries
                </h3>
                <button
                  onClick={loadDeliveries}
                  disabled={loading}
                  className="flex items-center gap-2 text-sm font-medium text-primary hover:opacity-80"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
                  />
                  Refresh
                </button>
              </div>

              {deliveries.length === 0 ? (
                <div className="text-center py-12">
                  <Clock className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">
                    No webhook deliveries yet
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-border">
                      <tr>
                        <th className="text-left py-3 px-4 text-xs font-medium text-muted-foreground uppercase">
                          Event
                        </th>
                        <th className="text-left py-3 px-4 text-xs font-medium text-muted-foreground uppercase">
                          Status
                        </th>
                        <th className="text-left py-3 px-4 text-xs font-medium text-muted-foreground uppercase">
                          Attempts
                        </th>
                        <th className="text-left py-3 px-4 text-xs font-medium text-muted-foreground uppercase">
                          Last attempt
                        </th>
                        <th className="text-right py-3 px-4 text-xs font-medium text-muted-foreground uppercase">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {deliveries.map((delivery) => (
                        <tr key={delivery.id} className="hover:bg-accent/40">
                          <td className="py-3 px-4">
                            <code className="text-xs font-mono text-foreground">
                              {delivery.event}
                            </code>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                statusBadgeClasses[delivery.status] ??
                                "bg-muted text-muted-foreground"
                              }`}
                            >
                              {delivery.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground">
                            {delivery.attempts}{" "}
                            {delivery.attempts === 1 ? "attempt" : "attempts"}
                          </td>
                          <td className="py-3 px-4 text-muted-foreground">
                            {new Date(delivery.lastAttemptAt).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex justify-end gap-3">
                              <button
                                onClick={() => handleViewDelivery(delivery.id)}
                                className="text-primary hover:opacity-80"
                                title="View details"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </button>
                              {delivery.status === "FAILED" && (
                                <button
                                  onClick={() => handleRetry(delivery.id)}
                                  className="text-warning-foreground hover:opacity-80"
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

      {/* Delivery details modal */}
      {showDeliveryModal && selectedDelivery && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setShowDeliveryModal(false)}
          />
          <div className="relative min-h-screen flex items-center justify-center p-4">
            <div
              className="relative bg-card border border-border rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6 border-b border-border bg-surface flex justify-between items-start">
                <div>
                  <h3 className="font-display text-lg font-semibold text-foreground">
                    Delivery details
                  </h3>
                  <code className="text-xs text-muted-foreground">
                    {selectedDelivery.id}
                  </code>
                </div>
                <button
                  onClick={() => setShowDeliveryModal(false)}
                  className="grid h-9 w-9 place-items-center hover:bg-accent rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Event</p>
                    <code className="text-sm text-foreground font-mono">
                      {selectedDelivery.event}
                    </code>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Status</p>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        statusBadgeClasses[selectedDelivery.status] ??
                        "bg-muted text-muted-foreground"
                      }`}
                    >
                      {selectedDelivery.status}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">
                      Status code
                    </p>
                    <p className="text-sm text-foreground">
                      {selectedDelivery.response?.status ?? "N/A"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">
                      Attempts
                    </p>
                    <p className="text-sm text-foreground">
                      {selectedDelivery.attempts}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground mb-2">Payload</p>
                  <pre className="bg-muted rounded-lg p-4 text-xs overflow-x-auto text-foreground">
                    {JSON.stringify(selectedDelivery.payload, null, 2)}
                  </pre>
                </div>

                {selectedDelivery.response && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">
                      Response
                    </p>
                    <pre className="bg-muted rounded-lg p-4 text-xs overflow-x-auto text-foreground">
                      {JSON.stringify(selectedDelivery.response, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WebhookManagement;
