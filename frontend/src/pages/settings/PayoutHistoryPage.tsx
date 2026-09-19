"use client";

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
  Info,
} from "lucide-react";

import api from "@/api/client";
import { IS_DEMO } from "@/config/app";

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

function ConnectAccountCard({ environment }: { environment: "test" | "live" }) {
  const { data: status, isLoading } = useQuery<PayoutAccountStatus>({
    queryKey: ["merchant", "payout-status", environment],
    queryFn: () => api.getPayoutStatus(),
    enabled: !IS_DEMO && environment === "live",
  });

  const [isRedirecting, setIsRedirecting] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const handleConnect = async () => {
    if (IS_DEMO || environment !== "live") return;

    setLinkError(null);
    setIsRedirecting(true);

    try {
      const response = await api.createPayoutOnboardingLink();
      window.location.href = response.data.url;
    } catch (err: any) {
      setIsRedirecting(false);
      setLinkError(
        err?.response?.data?.message ?? "Could not start bank account setup.",
      );
    }
  };

  const handleUpdateAccount = async () => {
    if (IS_DEMO || environment !== "live") return;

    setLinkError(null);
    setIsRedirecting(true);

    try {
      const response = await api.createPayoutAccountUpdateLink();
      window.location.href = response.data.url;
    } catch (err: any) {
      setIsRedirecting(false);
      setLinkError(
        err?.response?.data?.message ??
          "Could not open your payout account settings.",
      );
    }
  };

  if (IS_DEMO) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Landmark className="h-5 w-5" />
          </div>

          <div className="flex-1">
            <p className="font-medium text-foreground">Demo Payout Account</p>

            <p className="flex items-center gap-1 text-sm text-amber-600">
              <Info className="h-3.5 w-3.5" />
              Simulated payouts — no real bank required
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-lg bg-accent/50 p-3">
          <p className="text-xs text-muted-foreground">
            You are exploring the EBINUM demo environment. Payouts use simulated
            funds and do not connect to Stripe or move real money.
          </p>
        </div>
      </div>
    );
  }

  /*
   * Normal TEST environment.
   */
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
              <Info className="h-3.5 w-3.5" />
              Simulated payouts — no real bank required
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

  if (isLoading) {
    return (
      <div className="h-24 animate-pulse rounded-2xl border border-border bg-card p-5" />
    );
  }

  const isComplete = status?.stripeOnboardingStatus === "COMPLETE";
  const isRestricted = status?.stripeOnboardingStatus === "RESTRICTED";
  const isInProgress = status?.stripeOnboardingStatus === "IN_PROGRESS";
  const isNotStarted =
    !status || status.stripeOnboardingStatus === "NOT_STARTED";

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
                <ShieldCheck className="h-3.5 w-3.5" />
                Connected and ready for payouts
              </p>
            </>
          ) : isRestricted ? (
            <>
              <p className="font-medium text-foreground">
                Additional information needed
              </p>

              <p className="flex items-center gap-1 text-sm text-amber-600">
                <AlertTriangle className="h-3.5 w-3.5" />
                Stripe needs more details to verify your account
              </p>
            </>
          ) : isInProgress ? (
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

      {isNotStarted || isInProgress ? (
        <button
          onClick={handleConnect}
          disabled={isRedirecting}
          className="mt-4 flex items-center gap-2 rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground disabled:opacity-50"
        >
          {isRedirecting
            ? "Redirecting…"
            : isNotStarted
              ? "Connect bank account"
              : "Continue onboarding"}

          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      ) : (
        <button
          onClick={handleUpdateAccount}
          disabled={isRedirecting}
          className="mt-4 flex items-center gap-2 rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground disabled:opacity-50"
        >
          {isRedirecting ? "Redirecting…" : "Update account"}

          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      )}

      {linkError && <p className="mt-2 text-sm text-red-600">{linkError}</p>}
    </div>
  );
}

export default function PayoutsHistoryPage() {
  const environment = api.getEnvironment();
  const queryClient = useQueryClient();

  const [amount, setAmount] = useState("");

  const { data: status } = useQuery<PayoutAccountStatus>({
    queryKey: ["merchant", "payout-status", environment],
    queryFn: () => api.getPayoutStatus(),
    enabled: !IS_DEMO && environment === "live",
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

      queryClient.invalidateQueries({
        queryKey: ["merchant"],
      });

      setAmount("");
    },
  });

  const errorMessage = (payoutMutation.error as any)?.response?.data
    ?.message as string | undefined;

  const needsOnboarding = errorMessage?.toLowerCase().includes("onboarding");
  const isTestMode = environment === "test";
  const canWithdraw =
    IS_DEMO ||
    environment === "test" ||
    status?.stripeOnboardingStatus === "COMPLETE";

  return (
    <div className="w-full">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Payouts
          </h1>

          <p className="mt-1.5 text-sm text-muted-foreground">
            {IS_DEMO
              ? "Explore simulated payouts using demo funds. No real money moves."
              : isTestMode
                ? "Test payouts with simulated money. No real funds move."
                : "Connect a bank account and withdraw your available balance."}
          </p>
        </div>
      </div>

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
            placeholder={IS_DEMO || isTestMode ? "0.00 (simulated)" : "0.00"}
          />

          {(IS_DEMO || isTestMode) && (
            <p className="mt-1 text-xs text-amber-600">
              {IS_DEMO
                ? "Demo payout — simulated funds only"
                : "Test payout — simulated funds only"}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={payoutMutation.isPending || !canWithdraw}
          className={`rounded-lg px-4 py-2 text-sm font-medium text-secondary-foreground disabled:opacity-50 ${
            IS_DEMO || isTestMode
              ? "bg-amber-500 hover:bg-amber-600"
              : "bg-secondary"
          }`}
        >
          {payoutMutation.isPending
            ? "Sending…"
            : IS_DEMO || isTestMode
              ? "Test Withdraw"
              : "Withdraw"}
        </button>
      </form>

      {payoutMutation.isSuccess && (
        <div
          className={`mt-3 flex items-start gap-2 rounded-lg p-3 text-sm ${
            IS_DEMO || isTestMode
              ? "bg-amber-50 text-amber-700"
              : "bg-blue-50 text-blue-700"
          }`}
        >
          <ArrowRightLeft className="mt-0.5 h-4 w-4 shrink-0" />

          <span>
            {IS_DEMO || isTestMode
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

            {needsOnboarding && !isTestMode && !IS_DEMO && (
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
          <div className="py-8 text-center">
            <p className="text-sm text-muted-foreground">
              {IS_DEMO || isTestMode
                ? "No test payouts yet."
                : "No payouts yet."}
            </p>

            {(IS_DEMO || isTestMode) && (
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

              {(IS_DEMO || isTestMode) && (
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
