import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRightLeft,
  Landmark,
  ShieldCheck,
  ExternalLink,
  FlaskConical,
  Rocket,
  Info,
} from "lucide-react";
import api from "@/api/client";

type PayoutStatus =
  | "PENDING"
  | "TRANSFER_PROCESSING"
  | "TRANSFERRED"
  | "PAYOUT_PROCESSING"
  | "SUCCEEDED"
  | "FAILED";

interface Payout {
  id: string;
  amount: string;
  currency: string;
  status: PayoutStatus;
  failureReason: string | null;
  initiatedAt: string;
  completedAt: string | null;
}

// Non-terminal statuses — the frontend must never treat these as final,
// matching the backend rule that only the webhook (never the synchronous
// API response) sets SUCCEEDED.
const NON_TERMINAL: PayoutStatus[] = [
  "PENDING",
  "TRANSFER_PROCESSING",
  "TRANSFERRED",
  "PAYOUT_PROCESSING",
];

const STATUS_LABEL: Record<PayoutStatus, string> = {
  PENDING: "Starting",
  TRANSFER_PROCESSING: "Moving funds",
  TRANSFERRED: "Funds moved",
  PAYOUT_PROCESSING: "Sending to bank",
  SUCCEEDED: "Completed",
  FAILED: "Failed",
};

const STATUS_STYLE: Record<PayoutStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700",
  TRANSFER_PROCESSING: "bg-amber-50 text-amber-700",
  TRANSFERRED: "bg-amber-50 text-amber-700",
  PAYOUT_PROCESSING: "bg-amber-50 text-amber-700",
  SUCCEEDED: "bg-emerald-50 text-emerald-700",
  FAILED: "bg-red-50 text-red-700",
};

function StatusBadge({ status }: { status: PayoutStatus }) {
  const Icon =
    status === "SUCCEEDED"
      ? CheckCircle2
      : status === "FAILED"
        ? XCircle
        : Clock;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[status]}`}
    >
      <Icon className="h-3 w-3" />
      {STATUS_LABEL[status]}
    </span>
  );
}

interface PayoutAccountStatus {
  stripeOnboardingStatus:
    | "NOT_STARTED"
    | "IN_PROGRESS"
    | "RESTRICTED"
    | "COMPLETE";
  stripeChargesEnabled: boolean;
  stripePayoutsEnabled: boolean;
  stripeDetailsSubmitted: boolean;
  payoutBankLast4: string | null;
  payoutBankName: string | null;
}

// Environment banner component
function EnvironmentBanner({ environment }: { environment: "test" | "live" }) {
  const isTest = environment === "test";

  return (
    <div
      className={`mb-6 flex items-center gap-3 rounded-lg p-4 ${
        isTest
          ? "bg-amber-50 border border-amber-200"
          : "bg-emerald-50 border border-emerald-200"
      }`}
    >
      {isTest ? (
        <>
          <FlaskConical className="h-5 w-5 text-amber-600" />
          <div className="flex-1">
            <p className="font-medium text-amber-800">Test Mode</p>
            <p className="text-sm text-amber-700">
              No real money moves. Payouts are simulated and complete instantly.
              Use this to test your integration before going live.
            </p>
          </div>
        </>
      ) : (
        <>
          <Rocket className="h-5 w-5 text-emerald-600" />
          <div className="flex-1">
            <p className="font-medium text-emerald-800">Live Mode</p>
            <p className="text-sm text-emerald-700">
              Real money transactions. Connect your bank account to receive
              actual payouts. Funds will be transferred to your connected Stripe
              account.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function ConnectAccountCard({ environment }: { environment: "test" | "live" }) {
  const { data: status, isLoading } = useQuery<PayoutAccountStatus>({
    queryKey: ["merchant", "payout-status", environment],
    queryFn: () => api.getPayoutStatus(),
    enabled: environment === "live", // Only fetch in live mode
  });

  const [isRedirecting, setIsRedirecting] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const handleConnect = async () => {
    setLinkError(null);
    setIsRedirecting(true);
    try {
      const response = await api.createPayoutOnboardingLink();
      window.location.href = response.data.data.url;
    } catch (err: any) {
      setIsRedirecting(false);
      setLinkError(
        err?.response?.data?.message ?? "Could not start bank account setup.",
      );
    }
  };

  // Test mode: Show simplified card
  if (environment === "test") {
    return (
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Landmark className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <p className="font-medium text-foreground">Test Bank Account</p>
            <p className="flex items-center gap-1 text-sm text-amber-600">
              <Info className="h-3.5 w-3.5" /> Simulated payouts - no real bank
              required
            </p>
          </div>
        </div>
        <div className="mt-4 rounded-lg bg-accent/50 p-3">
          <p className="text-xs text-muted-foreground">
            In test mode, payouts are simulated and complete immediately. No
            Stripe Connect account is needed. Switch to Live mode to connect a
            real bank account and process actual payouts.
          </p>
        </div>
      </div>
    );
  }

  // Live mode: Show real Stripe Connect status
  if (isLoading) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5 h-24 animate-pulse" />
    );
  }

  const isComplete = status?.stripeOnboardingStatus === "COMPLETE";
  const isRestricted = status?.stripeOnboardingStatus === "RESTRICTED";

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Landmark className="h-5 w-5" />
        </div>
        <div className="flex-1">
          {isComplete ? (
            <>
              <p className="font-medium text-foreground">
                {status?.payoutBankName ?? "Bank account"} ••••{" "}
                {status?.payoutBankLast4}
              </p>
              <p className="flex items-center gap-1 text-sm text-emerald-600">
                <ShieldCheck className="h-3.5 w-3.5" /> Connected and ready for
                payouts
              </p>
            </>
          ) : isRestricted ? (
            <>
              <p className="font-medium text-foreground">
                Additional information needed
              </p>
              <p className="flex items-center gap-1 text-sm text-amber-600">
                <AlertTriangle className="h-3.5 w-3.5" /> Stripe needs more
                details to verify your account
              </p>
            </>
          ) : status?.stripeOnboardingStatus === "IN_PROGRESS" ? (
            <>
              <p className="font-medium text-foreground">
                Onboarding in progress
              </p>
              <p className="text-sm text-muted-foreground">
                Pick up where you left off
              </p>
            </>
          ) : (
            <>
              <p className="font-medium text-foreground">
                No bank account connected
              </p>
              <p className="text-sm text-muted-foreground">
                Connect one to start receiving real payouts
              </p>
            </>
          )}
        </div>
      </div>

      {!isComplete && (
        <button
          onClick={handleConnect}
          disabled={isRedirecting}
          className="mt-4 flex items-center gap-2 rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground disabled:opacity-50"
        >
          {isRedirecting
            ? "Redirecting…"
            : status?.stripeOnboardingStatus === "NOT_STARTED"
              ? "Connect bank account"
              : "Continue onboarding"}
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      )}

      {linkError && <p className="mt-2 text-sm text-red-600">{linkError}</p>}
    </div>
  );
}

export default function PayoutsHistoryPage() {
  const environment = api.getEnvironment(); // "test" | "live"
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");

  const { data: status } = useQuery<PayoutAccountStatus>({
    queryKey: ["merchant", "payout-status", environment],
    queryFn: () => api.getPayoutStatus(),
    enabled: environment === "live", // Only fetch in live mode
  });

  const { data: payouts, isLoading } = useQuery<Payout[]>({
    queryKey: ["merchant", "payouts", environment],
    queryFn: () => api.getPayouts(),
    refetchInterval: (query) => {
      const hasInFlight = query.state.data?.some((p) =>
        NON_TERMINAL.includes(p.status),
      );
      return hasInFlight ? 4000 : false;
    },
  });

  const payoutMutation = useMutation({
    mutationFn: () => api.createPayout(amount),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["merchant", "payouts", environment],
      });
      queryClient.invalidateQueries({ queryKey: ["merchant"] });
      setAmount("");
    },
  });

  const errorMessage = (payoutMutation.error as any)?.response?.data
    ?.message as string | undefined;

  const needsOnboarding = errorMessage?.toLowerCase().includes("onboarding");
  const canWithdraw =
    environment === "test" || status?.stripeOnboardingStatus === "COMPLETE";

  // Show a clear call-to-action if in test mode
  const isTestMode = environment === "test";

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Payouts
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {isTestMode
              ? "Test payouts with simulated money. No real funds move."
              : "Connect a bank account and withdraw your available balance."}
          </p>
        </div>
        <div
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            isTestMode
              ? "bg-amber-100 text-amber-700"
              : "bg-emerald-100 text-emerald-700"
          }`}
        >
          {isTestMode ? "TEST MODE" : "LIVE MODE"}
        </div>
      </div>

      <EnvironmentBanner environment={environment} />

      <div className="mt-6">
        <ConnectAccountCard environment={environment} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!amount || Number(amount) <= 0) return;
          payoutMutation.mutate();
        }}
        className="mt-6 flex items-end gap-2 rounded-2xl border border-border bg-card p-5"
      >
        <div className="flex-1">
          <label className="text-sm font-medium text-foreground">Amount</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            disabled={!canWithdraw}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm disabled:opacity-50"
            placeholder={isTestMode ? "0.00 (simulated)" : "0.00"}
          />
          {isTestMode && (
            <p className="mt-1 text-xs text-amber-600">
              Test payouts complete instantly using simulated funds
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={payoutMutation.isPending || !canWithdraw}
          className={`rounded-lg px-4 py-2 text-sm font-medium text-secondary-foreground disabled:opacity-50 ${
            isTestMode ? "bg-amber-500 hover:bg-amber-600" : "bg-secondary"
          }`}
        >
          {payoutMutation.isPending
            ? "Sending…"
            : isTestMode
              ? "Test Withdraw"
              : "Withdraw"}
        </button>
      </form>

      {payoutMutation.isSuccess && (
        <div
          className={`mt-3 flex items-start gap-2 rounded-lg p-3 text-sm ${
            isTestMode
              ? "bg-amber-50 text-amber-700"
              : "bg-blue-50 text-blue-700"
          }`}
        >
          <ArrowRightLeft className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {isTestMode
              ? "Test payout completed! No real money moved."
              : "Payout started — this can take a few minutes to reach your bank. You'll see the status update below automatically."}
          </span>
        </div>
      )}

      {payoutMutation.isError && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {errorMessage ?? "Payout could not be started."}
            {needsOnboarding && !isTestMode && (
              <>
                {" "}
                <button
                  onClick={() =>
                    (window.location.href = "/dashboard/settings/payout")
                  }
                  className="underline"
                >
                  Complete bank account setup
                </button>
                .
              </>
            )}
          </span>
        </div>
      )}

      <div className="mt-6 space-y-2">
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {payouts?.length === 0 && (
          <div className="text-center py-8">
            <p className="text-sm text-muted-foreground">
              {isTestMode ? "No test payouts yet." : "No payouts yet."}
            </p>
            {isTestMode && (
              <p className="mt-1 text-xs text-muted-foreground">
                Try a test withdrawal to see how the flow works
              </p>
            )}
          </div>
        )}
        {payouts?.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between rounded-xl border border-border bg-card p-4 text-sm"
          >
            <div>
              <p className="font-medium text-foreground">
                {p.amount} {p.currency}
              </p>
              <p className="text-xs text-muted-foreground">
                {new Date(p.initiatedAt).toLocaleString()}
              </p>
              {p.status === "FAILED" && p.failureReason && (
                <p className="mt-1 text-xs text-red-600">{p.failureReason}</p>
              )}
              {isTestMode && (
                <span className="mt-1 inline-block text-xs text-amber-600">
                  Simulated
                </span>
              )}
            </div>
            <StatusBadge status={p.status} />
          </div>
        ))}
      </div>
    </div>
  );
}
