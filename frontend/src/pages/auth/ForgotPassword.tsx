import { useState } from "react";
import toast from "react-hot-toast";
import api from "../../api/client";
import { ArrowLeft, Loader2, Mail, MailCheck } from "lucide-react";
import { Link } from "react-router-dom";
import AuthLayout from "@/components/auth/AuthLayout";

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const isValidEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value);

  const handleSubmit = async () => {
    if (!email.trim()) {
      setError("Enter your email address");
      return;
    }
    if (!isValidEmail(email)) {
      setError("Enter a valid email address");
      return;
    }
    setError("");
    setLoading(true);
    try {
      // POST /password-reset  { email }
      await api.requestPasswordReset(email);
      setSent(true);
    } catch (err: any) {
      // Deliberately generic: don't reveal whether the address exists.
      // Still surface real network/server failures.
      if (err?.response?.status && err.response.status >= 500) {
        toast.error("Something went wrong. Please try again.");
      } else {
        setSent(true);
      }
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

  if (sent) {
    return (
      <AuthLayout showLedger={false} eyebrow="Account recovery">
        <div className="text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <MailCheck className="h-6 w-6" />
          </div>
          <h2 className="mt-5 font-display text-[24px] font-bold tracking-tight text-foreground">
            Check your inbox
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            If an account exists for{" "}
            <span className="font-medium text-foreground">{email}</span>, we've
            sent a link to reset your password. It expires in 30 minutes.
          </p>

          <button
            onClick={handleSubmit}
            disabled={loading}
            className="mt-7 w-full cursor-pointer rounded-xl border border-border bg-card py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-secondary/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Resending…" : "Resend email"}
          </button>

          <Link
            to="/login"
            className="mt-5 flex items-center justify-center gap-1.5 text-[13px] font-medium text-secondary transition-colors hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      showLedger={false}
      eyebrow="Account recovery"
      panelTitle="Let's get you back in"
      panelSubtitle="We'll email you a secure, time-limited link so you can set a new password."
      features={[]}
    >
      <Link
        to="/login"
        className="mb-6 flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to sign in
      </Link>

      <h2 className="font-display text-[26px] font-bold tracking-tight text-foreground">
        Forgot your password?
      </h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Enter the email on your account and we'll send you a reset link.
      </p>

      <div className="mt-8 space-y-4" onKeyDown={handleKeyDown}>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Email address
          </label>
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
              <Mail className="h-4.5 w-4.5" />
            </div>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              placeholder="you@company.com"
              disabled={loading}
              autoComplete="email"
              autoFocus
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
              Sending link…
            </>
          ) : (
            "Send reset link"
          )}
        </button>
      </div>
    </AuthLayout>
  );
}

export default ForgotPasswordPage;
