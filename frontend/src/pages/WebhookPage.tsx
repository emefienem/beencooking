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
  Webhook as WebhookIcon,
} from "lucide-react";
import api from "@/api/client";
import type { WebhookDelivery, WebhookStatus } from "@/types/index.types";
import { SlideOver } from "@/components/SlideOver";
import { Checkbox } from "@/components/ui/checkbox";

const AVAILABLE_EVENTS = [
  { value: "payment.intent.created", label: "Payment Intent Created" },
  { value: "payment.succeeded", label: "Payment Succeeded" },
  { value: "payment.failed", label: "Payment Failed" },
  { value: "payment.cancelled", label: "Payment Cancelled" },
  { value: "payment.refunded", label: "Payment Refunded" },
  { value: "dispute.opened", label: "Dispute Opened" },
  { value: "dispute.won", label: "Dispute Won" },
  { value: "dispute.lost", label: "Dispute Lost" },
  { value: "payout.succeeded", label: "Payout Succeeded" },
  { value: "payout.failed", label: "Payout Failed" },
];

const EVENT_LABELS: Record<string, string> = Object.fromEntries(
  AVAILABLE_EVENTS.map((e) => [e.value, e.label]),
);

const statusBadgeClasses: Record<string, string> = {
  SUCCEEDED: "bg-success/12 text-success",
  FAILED: "bg-destructive/12 text-destructive",
  PENDING: "bg-warning/15 text-warning-foreground",
  RETRYING: "bg-warning/15 text-warning-foreground",
};

const statusIcon: Record<
  string,
  React.ComponentType<{ className?: string }>
> = {
  SUCCEEDED: CheckCircle2,
  FAILED: AlertCircle,
  PENDING: Clock,
  RETRYING: RefreshCw,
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

  const [webhookUrlBase, setWebhookUrlBase] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [verificationToken, setVerificationToken] = useState("");
  const [verificationInput, setVerificationInput] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);

  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [selectedDelivery, setSelectedDelivery] =
    useState<WebhookDelivery | null>(null);
  const [showDeliveryDrawer, setShowDeliveryDrawer] = useState(false);
  const autoRefreshRef = useRef<number | null>(null);

  const currentEnv = api.getEnvironment();

  const loadConfig = async () => {
    try {
      const cfg = await api.getWebhookConfig();
      setConfigUrl(cfg.url);
      setConfigVerified(cfg.verified);
      setConfigEvents(cfg.events ?? []);
      if (cfg.url) setWebhookUrlBase(cfg.url);
      if (cfg.events) setSelectedEvents(cfg.events);
    } catch {
      // no existing config yet — not an error state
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
      autoRefreshRef.current = setInterval(() => loadDeliveries(), 30000);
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

  const finalUrl = webhookUrlBase;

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
      setShowDeliveryDrawer(true);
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
    <div className="w-full">
      <div className="mb-6 flex items-center gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Webhooks
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Configure and monitor deliveries for{" "}
            <span className="font-medium text-foreground">{currentEnv}</span>{" "}
            mode.
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/8 p-4">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <p className="flex-1 text-sm text-destructive/90">{error}</p>
          <button
            onClick={() => setError("")}
            className="text-destructive hover:opacity-70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-success/20 bg-success/10 p-4">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
          <p className="flex-1 text-sm text-success">{success}</p>
          <button
            onClick={() => setSuccess("")}
            className="text-success hover:opacity-70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card">
        {/* Pill tabs, matching the payment-mode toggle pattern used elsewhere */}
        <div className="border-b border-border p-4">
          <div className="grid w-fit grid-cols-2 gap-2 rounded-xl border border-border bg-surface p-1">
            {[
              { id: "config", label: "Configuration" },
              { id: "deliveries", label: "Delivery history" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                  activeTab === tab.id
                    ? "border border-border bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeTab === "config" && (
          <div className="space-y-6 p-6">
            {configLoaded && configUrl && (
              <div className="rounded-xl border border-border bg-surface p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-foreground">
                    Current configuration
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      configVerified
                        ? "bg-success/12 text-success"
                        : "bg-warning/15 text-warning-foreground"
                    }`}
                  >
                    {configVerified ? "Verified" : "Pending verification"}
                  </span>
                </div>

                <div className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
                  <code className="flex-1 truncate text-xs font-mono text-foreground">
                    {configUrl}
                  </code>
                  <button
                    onClick={() => copyToClipboard(configUrl)}
                    className="shrink-0 text-muted-foreground hover:text-foreground"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mb-2 text-xs text-muted-foreground">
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
                        className="rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground"
                      >
                        {EVENT_LABELS[ev] ?? ev}
                      </span>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="border-b border-border pb-6">
              <h3 className="mb-4 font-display text-base font-semibold text-foreground">
                {configUrl
                  ? "Update webhook endpoint"
                  : "Configure webhook endpoint"}
              </h3>

              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">
                    Your endpoint base URL
                  </label>
                  <input
                    type="url"
                    value={webhookUrlBase}
                    onChange={(e) => setWebhookUrlBase(e.target.value)}
                    placeholder="https://api.example.com"
                    className="w-full rounded-lg border border-border bg-surface px-4 py-2.5 text-foreground outline-none focus:border-transparent focus:ring-2 focus:ring-ring"
                  />
                  <p className="mt-1.5 font-mono text-xs text-muted-foreground">
                    EBINUM will POST events to:{" "}
                    <span className="text-foreground">{`${finalUrl} appended automatically`}</span>
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">
                    Events to subscribe
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    {AVAILABLE_EVENTS.map((event) => (
                      <label
                        key={event.value}
                        className="flex cursor-pointer items-center gap-2"
                      >
                        <Checkbox
                          checked={selectedEvents.includes(event.value)}
                          onCheckedChange={() => toggleEvent(event.value)}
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
                  className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/92 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading
                    ? "Configuring…"
                    : configUrl
                      ? "Update webhook"
                      : "Configure webhook"}
                </button>
              </div>
            </div>

            {verificationToken && (
              <div className="border-b border-border pb-6">
                <h3 className="mb-4 font-display text-base font-semibold text-foreground">
                  Verify webhook
                </h3>
                <div className="mb-4 rounded-xl border border-warning/25 bg-warning/10 p-4">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning-foreground" />
                    <div className="flex-1">
                      <p className="mb-2 text-sm text-warning-foreground">
                        Send this token to your webhook endpoint to verify
                        ownership:
                      </p>
                      <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
                        <code className="flex-1 font-mono text-sm text-foreground">
                          {verificationToken}
                        </code>
                        <button
                          onClick={() => copyToClipboard(verificationToken)}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">
                      Enter the token received at your endpoint
                    </label>
                    <input
                      type="text"
                      value={verificationInput}
                      onChange={(e) => setVerificationInput(e.target.value)}
                      placeholder="Verification token"
                      className="w-full rounded-lg border border-border bg-surface px-4 py-2.5 text-foreground outline-none focus:border-transparent focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <button
                    onClick={handleVerify}
                    disabled={loading}
                    className="w-full rounded-lg bg-success px-4 py-2.5 text-sm font-semibold text-success-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {loading ? "Verifying…" : "Verify webhook"}
                  </button>
                </div>
              </div>
            )}

            {webhookSecret && (
              <div>
                <h3 className="mb-4 font-display text-base font-semibold text-foreground">
                  Webhook secret
                </h3>
                <div className="mb-4 rounded-xl border border-border bg-accent p-4">
                  <p className="mb-3 text-sm text-accent-foreground">
                    Use this secret to verify webhook signatures. Store it
                    securely — it won't be shown again.
                  </p>
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
                    <code className="flex-1 font-mono text-sm text-foreground">
                      {showSecret
                        ? webhookSecret
                        : `${webhookSecret.slice(0, 4)}${"•".repeat(webhookSecret.length - 4)}`}
                    </code>
                    <button
                      onClick={() => setShowSecret(!showSecret)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      {showSecret ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      onClick={() => copyToClipboard(webhookSecret)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <button
                  onClick={handleRotateSecret}
                  disabled={loading}
                  className="flex items-center gap-2 text-sm font-medium text-warning-foreground hover:opacity-80"
                >
                  <RefreshCw className="h-4 w-4" />
                  Rotate secret
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === "deliveries" && (
          <div className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-foreground">
                Recent deliveries
              </h3>
              <button
                onClick={loadDeliveries}
                disabled={loading}
                className="flex items-center gap-2 text-sm font-medium text-secondary hover:opacity-80"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>

            {deliveries.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-14 text-center">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-muted text-muted-foreground">
                  <WebhookIcon className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  No deliveries yet
                </p>
                <p className="text-xs text-muted-foreground">
                  They'll show up here once events start firing.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-border">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase text-muted-foreground">
                        Event
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase text-muted-foreground">
                        Status
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase text-muted-foreground">
                        Attempts
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase text-muted-foreground">
                        Last attempt
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium uppercase text-muted-foreground">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {deliveries.map((delivery) => {
                      const Icon = statusIcon[delivery.status] ?? Clock;
                      return (
                        <tr key={delivery.id} className="hover:bg-accent/40">
                          <td className="px-4 py-3">
                            <code className="font-mono text-xs text-foreground">
                              {delivery.event}
                            </code>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                statusBadgeClasses[delivery.status] ??
                                "bg-muted text-muted-foreground"
                              }`}
                            >
                              <Icon className="h-3 w-3" />
                              {delivery.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {delivery.attempts}{" "}
                            {delivery.attempts === 1 ? "attempt" : "attempts"}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {new Date(delivery.lastAttemptAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-3">
                              <button
                                onClick={() => handleViewDelivery(delivery.id)}
                                className="text-secondary hover:opacity-80"
                                title="View details"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </button>
                              {delivery.status === "FAILED" && (
                                <button
                                  onClick={() => handleRetry(delivery.id)}
                                  className="text-warning-foreground hover:opacity-80"
                                  title="Retry"
                                >
                                  <RefreshCw className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Delivery details — same slide-over pattern as the payment page */}
      <SlideOver
        open={showDeliveryDrawer}
        onClose={() => setShowDeliveryDrawer(false)}
        title="Delivery details"
        subtitle={selectedDelivery?.id}
        icon={WebhookIcon}
        widthClass="max-w-lg"
      >
        {selectedDelivery && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Event</p>
                <code className="font-mono text-sm text-foreground">
                  {selectedDelivery.event}
                </code>
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Status</p>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    statusBadgeClasses[selectedDelivery.status] ??
                    "bg-muted text-muted-foreground"
                  }`}
                >
                  {selectedDelivery.status}
                </span>
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">
                  Status code
                </p>
                <p className="text-sm text-foreground">
                  {selectedDelivery.response?.status ?? "N/A"}
                </p>
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Attempts</p>
                <p className="text-sm text-foreground">
                  {selectedDelivery.attempts}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs text-muted-foreground">Payload</p>
              <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-xs text-foreground">
                {JSON.stringify(selectedDelivery.payload, null, 2)}
              </pre>
            </div>

            {selectedDelivery.response && (
              <div>
                <p className="mb-2 text-xs text-muted-foreground">Response</p>
                <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-xs text-foreground">
                  {JSON.stringify(selectedDelivery.response, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </SlideOver>
    </div>
  );
};

export default WebhookManagement;
