import { useState, useEffect } from "react";
import {
  Copy,
  Trash2,
  AlertCircle,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Check,
  ShieldCheck,
  X,
} from "lucide-react";
import api from "../api/client";

const ApiKeysPage = () => {
  const [keys, setKeys] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyEnv, setNewKeyEnv] = useState<"TEST" | "LIVE">("TEST");
  const [createdKey, setCreatedKey] = useState<any>(null);
  const [showKey, setShowKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [error, setError] = useState("");
  const [canUseLive, setCanUseLive] = useState(false);

  useEffect(() => {
    const init = async () => {
      setCanUseLive(api.canUseLiveMode());
      await loadKeys();
    };
    init();

    const handleEsc = (e: KeyboardEvent) => e.key === "Escape" && closeModal();
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  const loadKeys = async () => {
    try {
      setLoading(true);
      const response = await api.getApiKeys();
      setKeys(response.keys || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load API keys");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateKey = async () => {
    if (!newKeyName.trim()) {
      setError("Please enter a key name");
      return;
    }
    if (newKeyEnv === "LIVE" && !canUseLive) {
      setError("Cannot create a live key without completing KYC verification.");
      return;
    }
    try {
      setError("");
      const response = await api.createApiKey({
        name: newKeyName,
        environment: newKeyEnv,
      });
      setCreatedKey(response.data);
      setNewKeyName("");
      await loadKeys();
    } catch (err: any) {
      setError(err?.error || "Failed to create API key");
    }
  };

  const handleRevokeKey = async (keyId: string, keyName: string) => {
    if (
      !confirm(
        `Are you sure you want to revoke "${keyName}"? This cannot be undone.`,
      )
    )
      return;
    try {
      await api.revokeApiKey(keyId);
      await loadKeys();
    } catch {
      setError("Failed to revoke API key");
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const closeModal = () => {
    setShowCreateModal(false);
    setCreatedKey(null);
    setNewKeyName("");
    setNewKeyEnv("TEST");
    setError("");
    setShowKey(false);
  };

  const testKeys = keys.filter((k) => k.environment === "TEST");
  const liveKeys = keys.filter((k) => k.environment === "LIVE");

  return (
    <div className="mx-auto max-w-5xl">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            API keys
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Authenticate requests to the EBINUM API from your servers.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/92"
        >
          <Plus className="h-4 w-4" />
          Create key
        </button>
      </div>

      {/* Security notice */}
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-warning/25 bg-warning/10 p-4">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-warning-foreground" />
        <div className="text-sm text-warning-foreground">
          <p className="font-semibold">Keys are shown only once</p>
          <p className="mt-0.5 opacity-80">
            Store new keys somewhere secure immediately after creation — EBINUM
            can't display them again.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-destructive/20 bg-destructive/8 p-3.5">
          <p className="text-sm text-destructive/90">{error}</p>
          <button
            onClick={() => setError("")}
            className="text-destructive hover:opacity-70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-8 flex justify-center py-16">
          <RefreshCw className="h-6 w-6 animate-spin text-secondary" />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <KeySection
            title="Test environment"
            env="TEST"
            keys={testKeys}
            onRevoke={handleRevokeKey}
          />
          <KeySection
            title="Live environment"
            env="LIVE"
            keys={liveKeys}
            onRevoke={handleRevokeKey}
            canUseLive={canUseLive}
          />
        </div>
      )}

      {/* Create key modal */}
      {showCreateModal && !createdKey && (
        <Modal onClose={closeModal}>
          <h2 className="font-display text-lg font-bold text-foreground">
            Create API key
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Scoped to a single environment — test or live.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-destructive/20 bg-destructive/8 p-3">
              <p className="text-sm text-destructive/90">{error}</p>
            </div>
          )}

          <div className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Key name
              </label>
              <input
                type="text"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="e.g. Production backend"
                className="w-full rounded-lg border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition focus:border-transparent focus:ring-2 focus:ring-ring"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Environment
              </label>
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface p-1">
                <button
                  type="button"
                  onClick={() => setNewKeyEnv("TEST")}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                    newKeyEnv === "TEST"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Test
                </button>
                <button
                  type="button"
                  disabled={!canUseLive}
                  onClick={() => canUseLive && setNewKeyEnv("LIVE")}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    newKeyEnv === "LIVE"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Live {!canUseLive && "(KYC required)"}
                </button>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={handleCreateKey}
                className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/92"
              >
                Create key
              </button>
              <button
                onClick={closeModal}
                className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-accent"
              >
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Created key modal */}
      {createdKey && (
        <Modal onClose={closeModal}>
          <div className="mb-5 text-center">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-success/12">
              <ShieldCheck className="h-6 w-6 text-success" />
            </div>
            <h2 className="font-display text-lg font-bold text-foreground">
              Key created
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {createdKey.message}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Your API key
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 overflow-x-auto rounded-lg border border-border bg-card px-3 py-2.5 font-mono text-sm text-foreground">
                {showKey ? createdKey.apiKey : "•".repeat(40)}
              </div>
              <button
                onClick={() => setShowKey(!showKey)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border transition hover:bg-accent"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
              <button
                onClick={() => copyToClipboard(createdKey.apiKey)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition hover:bg-primary/92"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
            {copiedKey && (
              <p className="mt-2 flex items-center gap-1 text-xs font-medium text-success">
                <Check className="h-3 w-3" /> Copied to clipboard
              </p>
            )}
          </div>

          <div className="mt-4 rounded-lg border border-warning/25 bg-warning/10 p-3">
            <p className="text-sm text-warning-foreground">
              <strong>This is the only time you'll see this key.</strong> Store
              it securely now.
            </p>
          </div>

          <button
            onClick={closeModal}
            className="mt-5 w-full rounded-lg bg-foreground px-4 py-2.5 text-sm font-semibold text-background transition hover:opacity-90"
          >
            I've saved my key
          </button>
        </Modal>
      )}
    </div>
  );
};

// ---------------- KEY SECTION ----------------
const KeySection = ({ title, env, keys, onRevoke, canUseLive }: any) => {
  const badgeClass =
    env === "LIVE"
      ? "bg-success/12 text-success"
      : "bg-secondary/12 text-secondary";

  if (!keys.length && env === "LIVE" && !canUseLive) {
    return (
      <div className="rounded-2xl border border-border bg-card px-6 py-10 text-center">
        <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-muted text-muted-foreground">
          <AlertCircle className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-foreground">
          Complete KYC verification to create live keys
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Live mode requires an approved KYC status.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-6 py-4">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badgeClass}`}
        >
          {env}
        </span>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      </div>

      {!keys.length ? (
        <div className="px-6 py-10 text-center text-sm text-muted-foreground">
          No {env.toLowerCase()} keys yet. Create one to get started.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {keys.map((key: any) => (
            <KeyRow key={key.id} keyData={key} onRevoke={onRevoke} />
          ))}
        </div>
      )}
    </div>
  );
};

// ---------------- KEY ROW ----------------
const KeyRow = ({ keyData, onRevoke }: any) => {
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState(false);
  const isActive = !keyData.isRevoked;

  const copyKey = () => {
    navigator.clipboard.writeText(keyData.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="px-6 py-4 transition hover:bg-accent/40">
      <div className="flex flex-wrap items-center gap-2.5">
        <h3 className="font-semibold text-foreground">{keyData.name}</h3>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            isActive
              ? "bg-success/12 text-success"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {keyData.status}
        </span>
        <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
          {keyData.createdBy}
        </span>
      </div>

      <div className="mt-1.5 flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span>Created {new Date(keyData.createdAt).toLocaleDateString()}</span>
        {keyData.lastUsedAt && (
          <span>
            Last used {new Date(keyData.lastUsedAt).toLocaleDateString()}
          </span>
        )}
      </div>

      {isActive && (
        <div className="mt-3 flex items-center gap-2">
          <div className="flex-1 overflow-x-auto rounded-lg border border-border bg-surface px-3 py-1.5 font-mono text-xs text-foreground">
            {showKey ? keyData.apiKey : "•".repeat(40)}
          </div>
          <button
            onClick={() => setShowKey(!showKey)}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border transition hover:bg-accent"
          >
            {showKey ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            onClick={copyKey}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition hover:bg-primary/92"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          {copied && (
            <span className="text-xs font-medium text-success">Copied!</span>
          )}
          <button
            onClick={() => onRevoke(keyData.id, keyData.name)}
            className="ml-auto flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-destructive transition hover:bg-destructive/8"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Revoke
          </button>
        </div>
      )}
    </div>
  );
};

// ---------------- MODAL ----------------
const Modal = ({ children, onClose }: any) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
    <div
      className="fixed inset-0 bg-foreground/40 backdrop-blur-sm"
      onClick={onClose}
    />
    <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
      {children}
    </div>
  </div>
);

export default ApiKeysPage;
