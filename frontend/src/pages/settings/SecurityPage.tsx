import { useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Copy,
  Check,
  Loader2,
  Lock,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import api from "@/api/client";

type Stage = "idle" | "setting-up" | "confirming" | "disabling";

interface SetupData {
  qrCodeDataUrl?: string;
  secret: string;
}

function SecurityPage() {
  // Replace with the real value from your auth/profile context.
  const [twoFAEnabled, setTwoFAEnabled] = useState(false);

  const [stage, setStage] = useState<Stage>("idle");
  const [setupData, setSetupData] = useState<SetupData | null>(null);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  const resetFlow = () => {
    setStage("idle");
    setSetupData(null);
    setCode("");
  };

  const startSetup = async () => {
    setLoading(true);
    try {
      // POST /2fa/setup -> { secret, qrCodeDataUrl }
      const res = await api.setup2FA();
      setSetupData({
        secret: res.data.data.secret,
        qrCodeDataUrl: res.data.data.qrCodeDataUrl,
      });
      setStage("confirming");
    } catch (err: any) {
      toast.error(
        err?.response?.data?.error || "Couldn't start 2FA setup. Try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const confirmEnable = async () => {
    if (code.trim().length !== 6) {
      toast.error("Enter the 6-digit code from your authenticator app");
      return;
    }
    setLoading(true);
    try {
      // POST /2fa/enable -> { code }
      await api.enable2FA(code.trim());
      toast.success("Two-factor authentication is now on");
      setTwoFAEnabled(true);
      resetFlow();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.error || "That code didn't match. Try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const confirmDisable = async () => {
    if (code.trim().length !== 6) {
      toast.error("Enter the 6-digit code from your authenticator app");
      return;
    }
    setLoading(true);
    try {
      // POST /2fa/disable -> { code }
      await api.disable2FA(code.trim());
      toast.success("Two-factor authentication is now off");
      setTwoFAEnabled(false);
      resetFlow();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.error || "That code didn't match. Try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const copySecret = async () => {
    if (!setupData) return;
    await navigator.clipboard.writeText(setupData.secret);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to="/dashboard/settings"
        className="mb-6 flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to settings
      </Link>

      <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
        Security
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Protect your account with two-factor authentication.
      </p>

      {/* Status card */}
      <div className="mt-7 rounded-2xl border border-border bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
                twoFAEnabled
                  ? "bg-success/15 text-success"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {twoFAEnabled ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <ShieldOff className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-medium text-foreground">
                  Two-factor authentication
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    twoFAEnabled
                      ? "bg-success/15 text-success"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {twoFAEnabled ? "Enabled" : "Disabled"}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {twoFAEnabled
                  ? "You'll be asked for a code from your authenticator app when you sign in."
                  : "Add an extra layer of security using an authenticator app like Google Authenticator or 1Password."}
              </p>
            </div>
          </div>

          {stage === "idle" &&
            (twoFAEnabled ? (
              <button
                onClick={() => setStage("disabling")}
                className="shrink-0 cursor-pointer rounded-lg border border-destructive/30 px-3.5 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/5"
              >
                Disable
              </button>
            ) : (
              <button
                onClick={startSetup}
                disabled={loading}
                className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Enable
              </button>
            ))}
        </div>

        {/* Setup / confirm flow */}
        {stage === "confirming" && setupData && (
          <div className="mt-6 border-t border-border pt-6">
            <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
              {setupData.qrCodeDataUrl && (
                <div className="grid h-36 w-36 shrink-0 place-items-center rounded-xl border border-border bg-white p-2">
                  <img
                    src={setupData.qrCodeDataUrl}
                    alt="Scan this QR code with your authenticator app"
                    className="h-full w-full"
                  />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  1. Scan the QR code
                </p>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Open your authenticator app and scan the code, or enter this
                  key manually:
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg border border-border bg-muted px-3 py-2 font-mono text-[12.5px] text-foreground">
                    {setupData.secret}
                  </code>
                  <button
                    onClick={copySecret}
                    className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:text-foreground"
                    aria-label="Copy secret key"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-success" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <p className="mt-5 text-sm font-medium text-foreground">
                  2. Enter the 6-digit code
                </p>
                <div className="mt-2 flex items-center gap-2.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    autoFocus
                    className="w-32 rounded-lg border border-input bg-surface px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.3em] text-foreground focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <button
                    onClick={confirmEnable}
                    disabled={loading || code.length !== 6}
                    className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Confirm
                  </button>
                  <button
                    onClick={resetFlow}
                    disabled={loading}
                    className="cursor-pointer rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Disable flow */}
        {stage === "disabling" && (
          <div className="mt-6 border-t border-border pt-6">
            <p className="text-sm font-medium text-foreground">
              Confirm with your authenticator app
            </p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Enter your current 6-digit code to turn off two-factor
              authentication.
            </p>
            <div className="mt-3 flex items-center gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                autoFocus
                className="w-32 rounded-lg border border-input bg-surface px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.3em] text-foreground focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <button
                onClick={confirmDisable}
                disabled={loading || code.length !== 6}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-destructive px-4 py-2.5 text-sm font-semibold text-destructive-foreground transition-colors hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Disable 2FA
              </button>
              <button
                onClick={resetFlow}
                disabled={loading}
                className="cursor-pointer rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Password */}
      <div className="mt-4 flex items-center justify-between rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center gap-4">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-medium text-foreground">Password</h2>
            <p className="text-sm text-muted-foreground">
              Reset your password by email.
            </p>
          </div>
        </div>
        <Link
          to="/forgot-password"
          className="shrink-0 rounded-lg border border-border px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-secondary/40"
        >
          Reset password
        </Link>
      </div>
    </div>
  );
}

export default SecurityPage;
