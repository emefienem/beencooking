import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "@/components/auth/AuthLayout";
import api from "@/api/client";

const RULES = [
  {
    key: "length",
    label: "At least 8 characters",
    test: (v: string) => v.length >= 8,
  },
  {
    key: "upper",
    label: "One uppercase letter",
    test: (v: string) => /[A-Z]/.test(v),
  },
  { key: "number", label: "One number", test: (v: string) => /[0-9]/.test(v) },
];

function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const failedRules = useMemo(
    () => RULES.filter((r) => !r.test(newPassword)),
    [newPassword],
  );

  const handleSubmit = async () => {
    if (!token) {
      toast.error("This reset link is invalid. Request a new one.");
      return;
    }
    if (failedRules.length > 0) {
      setError("Your password doesn't meet the requirements below");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await api.confirmPasswordReset(token, newPassword);
      setDone(true);
    } catch (err: any) {
      const message =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        "This link may have expired. Request a new one and try again.";
      toast.error(message, { duration: 5000 });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  };

  if (!token) {
    return (
      <AuthLayout showLedger={false} eyebrow="Account recovery" features={[]}>
        <div className="text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="mt-5 font-display text-[24px] font-bold tracking-tight text-foreground">
            Invalid or expired link
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            This password reset link is missing or no longer valid. Request a
            new one to continue.
          </p>
          <Link
            to="/forgot-password"
            className="mt-7 inline-flex w-full items-center justify-center rounded-xl bg-primary py-3 text-[15px] font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/92"
          >
            Request new link
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (done) {
    return (
      <AuthLayout showLedger={false} eyebrow="Account recovery" features={[]}>
        <div className="text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-success/15 text-success">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="mt-5 font-display text-[24px] font-bold tracking-tight text-foreground">
            Password updated
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Your password has been reset. Use it to sign in to your account.
          </p>
          <button
            onClick={() => navigate("/login")}
            className="mt-7 w-full cursor-pointer rounded-xl bg-primary py-3 text-[15px] font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/92"
          >
            Continue to sign in
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      showLedger={false}
      eyebrow="Account recovery"
      panelTitle="Choose a strong new password"
      panelSubtitle="Pick something you haven't used before on EBINUM."
      features={[]}
    >
      <h2 className="font-display text-[26px] font-bold tracking-tight text-foreground">
        Set a new password
      </h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Your new password must be different from previous passwords.
      </p>

      <div className="mt-8 space-y-4" onKeyDown={handleKeyDown}>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            New password
          </label>
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
              <Lock className="h-4.5 w-4.5" />
            </div>
            <input
              type={showPassword ? "text" : "password"}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (error) setError("");
              }}
              placeholder="Min. 8 characters"
              disabled={loading}
              autoComplete="new-password"
              autoFocus
              className="w-full rounded-lg border border-input bg-surface py-2.5 pl-11 pr-11 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-muted-foreground transition-colors hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="h-4.5 w-4.5" />
              ) : (
                <Eye className="h-4.5 w-4.5" />
              )}
            </button>
          </div>
        </div>

        {/* live requirement checklist */}
        <ul className="grid grid-cols-1 gap-1.5 rounded-lg bg-muted/60 p-3">
          {RULES.map((rule) => {
            const met = rule.test(newPassword);
            return (
              <li
                key={rule.key}
                className={`flex items-center gap-2 text-[12.5px] transition-colors ${
                  met ? "text-success" : "text-muted-foreground"
                }`}
              >
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${met ? "opacity-100" : "opacity-40"}`}
                />
                {rule.label}
              </li>
            );
          })}
        </ul>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Confirm new password
          </label>
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
              <Lock className="h-4.5 w-4.5" />
            </div>
            <input
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (error) setError("");
              }}
              placeholder="Re-enter your new password"
              disabled={loading}
              autoComplete="new-password"
              aria-invalid={!!error}
              className={`w-full rounded-lg border bg-surface py-2.5 pl-11 pr-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 ${
                error
                  ? "border-destructive focus:ring-destructive"
                  : "border-input"
              }`}
            />
          </div>
          {error && (
            <p className="mt-1.5 text-[12.5px] text-destructive">{error}</p>
          )}
        </div>

        <button
          onClick={handleSubmit}
          disabled={loading}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary py-3 text-[15px] font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/92 active:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4.5 w-4.5 animate-spin" />
              Updating password…
            </>
          ) : (
            "Reset password"
          )}
        </button>
      </div>
    </AuthLayout>
  );
}

export default ResetPasswordPage;
