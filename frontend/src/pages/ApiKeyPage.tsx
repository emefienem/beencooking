import { useState, useEffect } from "react";
import {
  Key,
  Copy,
  Trash2,
  AlertCircle,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
} from "lucide-react";
import api from "../api/client";
import clsx from "clsx";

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
  // const [currentEnv, setCurrentEnv] = useState(api.getEnvironment());
  const [canUseLive, setCanUseLive] = useState(false);

  // Load keys & environment
  useEffect(() => {
    const init = async () => {
      setCanUseLive(api.canUseLiveMode());
      await loadKeys();
    };
    init();

    // Listen for environment changes in localStorage
    // const handleEnvChange = () => setCurrentEnv(api.getEnvironment());
    // window.addEventListener("storage", handleEnvChange);

    // Close modal on ESC
    const handleEsc = (e: KeyboardEvent) => e.key === "Escape" && closeModal();
    window.addEventListener("keydown", handleEsc);

    return () => {
      // window.removeEventListener("storage", handleEnvChange);
      window.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const loadKeys = async () => {
    try {
      setLoading(true);
      const response = await api.getApiKeys();
      console.log(response);
      setKeys(response.keys || []);
    } catch (err: any) {
      console.error(err);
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
      console.log(response.data);
      setCreatedKey(response.data);
      setNewKeyName("");
      await loadKeys();
    } catch (err: any) {
      console.error(err);
      setError(err?.error || "Failed to create API key");
    }
  };

  const handleRevokeKey = async (keyId: string, keyName: string) => {
    if (
      !confirm(
        `Are you sure you want to revoke "${keyName}"? This cannot be undone.`
      )
    )
      return;
    try {
      await api.revokeApiKey(keyId);
      await loadKeys();
    } catch (err: any) {
      console.error(err);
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
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <Key className="w-8 h-8 text-blue-600" /> API Keys
            </h1>
            <p className="text-gray-600 mt-2">Manage your API keys securely.</p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5" /> Create New Key
          </button>
        </div>

        {/* Environment Badge */}
        {/* <div
          className={clsx(
            "inline-flex items-center gap-2 px-4 py-2 rounded-lg mb-6",
            currentEnv === "live"
              ? "bg-green-100 text-green-800"
              : "bg-blue-100 text-blue-800"
          )}
        >
          <div
            className={clsx(
              "w-2 h-2 rounded-full",
              currentEnv === "live" ? "bg-green-600" : "bg-blue-600"
            )}
          />
          {currentEnv === "live" ? "Live Mode" : "Test Mode"}
        </div> */}

        {/* Alert */}
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-800">
              <p className="font-semibold mb-1">Important Security Notice</p>
              <p>
                API keys are only shown once upon creation. Store them securely.
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
          </div>
        ) : (
          <>
            {/* Test Keys */}
            <KeySection
              title="Test Environment Keys"
              env="TEST"
              keys={testKeys}
              onRevoke={handleRevokeKey}
            />

            {/* Live Keys */}
            <KeySection
              title="Live Environment Keys"
              env="LIVE"
              keys={liveKeys}
              onRevoke={handleRevokeKey}
              canUseLive={canUseLive}
            />
          </>
        )}

        {/* Create Key Modal */}
        {showCreateModal && !createdKey && (
          <Modal onClose={closeModal}>
            <h2 className="text-xl font-bold text-gray-900 mb-4">
              Create New API Key
            </h2>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Key Name
                </label>
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="e.g., Production API Key"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Environment
                </label>
                <select
                  value={newKeyEnv}
                  onChange={(e) =>
                    setNewKeyEnv(e.target.value as "TEST" | "LIVE")
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  disabled={!canUseLive && newKeyEnv === "LIVE"}
                >
                  <option value="TEST">Test</option>
                  <option value="LIVE" disabled={!canUseLive}>
                    Live {!canUseLive && "(KYC Required)"}
                  </option>
                </select>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  onClick={handleCreateKey}
                  className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Create Key
                </button>
                <button
                  onClick={closeModal}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </Modal>
        )}

        {/* Created Key Modal */}
        {createdKey && (
          <Modal onClose={closeModal}>
            <div className="text-center mb-4">
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <Key className="w-6 h-6 text-green-600" />
              </div>
              <h2 className="text-xl font-bold text-gray-900">
                API Key Created!
              </h2>
              <p className="text-sm text-gray-600 mt-2">{createdKey.message}</p>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Your API Key
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-white border border-gray-300 rounded-lg px-3 py-2 font-mono text-sm overflow-x-auto">
                  {showKey ? createdKey.apiKey : "•".repeat(40)}
                </div>
                <button
                  onClick={() => setShowKey(!showKey)}
                  className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  {showKey ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
                <button
                  onClick={() => copyToClipboard(createdKey.apiKey)}
                  className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <Copy className="w-5 h-5" />
                </button>
              </div>
              {copiedKey && (
                <p className="text-sm text-green-600 mt-2">
                  ✓ Copied to clipboard
                </p>
              )}
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4">
              <p className="text-sm text-amber-800">
                <strong>Warning:</strong> This is the only time you'll see this
                key. Store it securely now.
              </p>
            </div>

            <button
              onClick={closeModal}
              className="w-full bg-gray-900 text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors"
            >
              I've Saved My Key
            </button>
          </Modal>
        )}
      </div>
    </div>
  );
};

// ---------------- KEY SECTION ----------------
const KeySection = ({ title, env, keys, onRevoke, canUseLive }: any) => {
  if (!keys.length && env === "LIVE" && !canUseLive) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6 px-6 py-8 text-center">
        <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-3" />
        <p className="text-gray-600 font-medium">
          Complete KYC verification to create live keys
        </p>
        <p className="text-sm text-gray-500 mt-1">
          Live mode requires approved KYC status
        </p>
      </div>
    );
  }

  if (!keys.length) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6 px-6 py-8 text-center text-gray-500">
        No {env.toLowerCase()} keys found. Create one to get started.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6">
      <div className="px-6 py-4 border-b border-gray-200">
        <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <span
            className={clsx(
              "px-2 py-1 text-xs font-medium rounded",
              env === "LIVE"
                ? "bg-green-100 text-green-700"
                : "bg-blue-100 text-blue-700"
            )}
          >
            {env}
          </span>
          {title}
        </h2>
      </div>
      <div className="divide-y divide-gray-200">
        {keys.map((key: any) => (
          <KeyRow key={key.id} keyData={key} onRevoke={onRevoke} />
        ))}
      </div>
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
    <div className="px-6 py-4 hover:bg-gray-50 transition-colors flex flex-col md:flex-row md:justify-between md:items-center gap-2">
      <div>
        <div className="flex items-center gap-3 mb-2">
          <h3 className="font-semibold text-gray-900">{keyData.name}</h3>
          <span
            className={`px-2 py-1 text-xs font-medium rounded ${
              isActive
                ? "bg-green-100 text-green-700"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {keyData.status}
          </span>
          <span className="px-2 py-1 text-xs font-medium rounded bg-gray-100 text-gray-600">
            {keyData.createdBy}
          </span>
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-gray-600">
          <span>
            Created: {new Date(keyData.createdAt).toLocaleDateString()}
          </span>
          {keyData.lastUsedAt && (
            <span>
              Last used: {new Date(keyData.lastUsedAt).toLocaleDateString()}
            </span>
          )}
        </div>
        {isActive && (
          <div className="flex items-center gap-2 mt-2">
            <div className="flex-1 bg-gray-100 border border-gray-200 rounded-lg px-3 py-1 font-mono text-sm overflow-x-auto">
              {showKey ? keyData.apiKey : "•".repeat(40)}
            </div>
            <button
              onClick={() => setShowKey(!showKey)}
              className="p-1 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              {showKey ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
            <button
              onClick={copyKey}
              className="p-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Copy className="w-4 h-4" />
            </button>
            {copied && <span className="text-green-600 text-sm">Copied!</span>}
            <button
              onClick={() => onRevoke(keyData.id, keyData.name)}
              className="flex items-center gap-1 px-2 py-1 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            >
              <Trash2 className="w-4 h-4" /> Revoke
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------- MODAL ----------------
const Modal = ({ children }: any) => (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
    <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
      {children}
    </div>
  </div>
);

export default ApiKeysPage;
