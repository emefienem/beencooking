import { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  Clock,
  CreditCard,
  Radio,
  Undo2,
  AlertOctagon,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
  Loader2,
  FileText,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import api from "@/api/client";
import type { PaymentEvent } from "@/types/index.types";

type Tone = "neutral" | "success" | "danger" | "warning";

const EVENT_META: Record<string, { label: string; icon: any; tone: Tone }> = {
  INTENT_CREATED: {
    label: "Transaction created",
    icon: FileText,
    tone: "neutral",
  },
  INTENT_CONFIRMED: {
    label: "Payment confirmed",
    icon: Clock,
    tone: "neutral",
  },
  RISK_STARTED: {
    label: "Risk assessment started",
    icon: ShieldAlert,
    tone: "neutral",
  },
  RISK_COMPLETED: {
    label: "Risk assessment completed",
    icon: ShieldAlert,
    tone: "neutral",
  },
  PROVIDER_REQUEST: {
    label: "Authorization requested",
    icon: CreditCard,
    tone: "neutral",
  },
  PROVIDER_RESPONSE: {
    label: "Authorization response received",
    icon: CreditCard,
    tone: "neutral",
  },
  PAYMENT_SUCCEEDED: {
    label: "Payment succeeded",
    icon: CheckCircle2,
    tone: "success",
  },
  PAYMENT_FAILED: { label: "Payment failed", icon: XCircle, tone: "danger" },
  WEBHOOK_RECEIVED: {
    label: "Provider webhook received",
    icon: Radio,
    tone: "neutral",
  },
  WEBHOOK_PROCESSED: {
    label: "Provider webhook processed",
    icon: Radio,
    tone: "neutral",
  },
  BALANCE_UPDATED: {
    label: "Funds settled to balance",
    icon: CheckCircle2,
    tone: "success",
  },
  REFUND_CREATED: { label: "Refund initiated", icon: Undo2, tone: "warning" },
  REFUND_SUCCEEDED: { label: "Refund completed", icon: Undo2, tone: "success" },
  REFUND_FAILED: { label: "Refund failed", icon: XCircle, tone: "danger" },
  DISPUTE_OPENED: {
    label: "Dispute opened",
    icon: AlertOctagon,
    tone: "danger",
  },
  DISPUTE_RESOLVED: {
    label: "Dispute resolved",
    icon: AlertOctagon,
    tone: "neutral",
  },
  MERCHANT_WEBHOOK_QUEUED: {
    label: "Webhook queued to your endpoint",
    icon: Radio,
    tone: "neutral",
  },
  MERCHANT_WEBHOOK_DELIVERED: {
    label: "Webhook delivered to your endpoint",
    icon: CheckCircle2,
    tone: "success",
  },
  MERCHANT_WEBHOOK_FAILED: {
    label: "Webhook delivery to your endpoint failed",
    icon: XCircle,
    tone: "danger",
  },
};

const toneClasses: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground border-border",
  success: "bg-success/12 text-success border-success/20",
  danger: "bg-destructive/12 text-destructive border-destructive/20",
  warning: "bg-warning/15 text-warning-foreground border-warning/20",
};

function buildDetailLine(event: PaymentEvent): string | null {
  const m = event.metadata || {};
  switch (event.type) {
    case "RISK_COMPLETED":
      return typeof m.score === "number"
        ? `Risk score ${m.score}${event.status ? ` · ${event.status}` : ""}`
        : null;
    case "PROVIDER_RESPONSE":
      return m.failureReason || m.failureCode || event.status || null;
    case "PAYMENT_FAILED":
      return m.failureReason || m.failureCode || null;
    case "REFUND_CREATED":
    case "REFUND_SUCCEEDED":
    case "REFUND_FAILED":
      return m.amount ? `Amount: ${m.amount}` : null;
    case "DISPUTE_OPENED":
      return m.reason || null;
    case "DISPUTE_RESOLVED":
      return event.status || null;
    default:
      return event.status || null;
  }
}

const PaymentEventTimeline = ({ transactionId }: { transactionId: string }) => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["transaction-events", transactionId],
    queryFn: () => api.getTransactionEvents(transactionId),
    enabled: !!transactionId,
  });

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-6 justify-center">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading timeline…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="text-sm text-muted-foreground py-6 text-center">
        Couldn't load the event timeline.
      </div>
    );
  }

  const events = data?.events ?? [];

  if (events.length === 0) {
    return (
      <div className="text-sm text-muted-foreground py-6 text-center">
        No timeline events recorded for this transaction yet.
      </div>
    );
  }

  return (
    <div className="space-y-0">
      {events.map((event, i) => {
        const meta = EVENT_META[event.type] ?? {
          label: event.type,
          icon: Clock,
          tone: "neutral" as const,
        };
        const Icon = meta.icon;
        const detail = buildDetailLine(event);
        const isOpen = !!expanded[event.id];
        const hasMetadata =
          event.metadata && Object.keys(event.metadata).length > 0;
        const isLast = i === events.length - 1;

        return (
          <div key={event.id} className="flex gap-3">
            {/* Timeline rail */}
            <div className="flex flex-col items-center">
              <div
                className={`grid place-items-center w-7 h-7 rounded-full border ${toneClasses[meta.tone]}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </div>
              {!isLast && <div className="w-px flex-1 bg-border my-1" />}
            </div>

            {/* Content */}
            <div className={`flex-1 ${isLast ? "pb-0" : "pb-4"}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-foreground">
                  {meta.label}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                  {new Date(event.occurredAt).toLocaleTimeString()}
                </span>
              </div>

              <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
                <span>{event.source}</span>
                {event.provider && (
                  <>
                    <span>·</span>
                    <span>{event.provider}</span>
                  </>
                )}
              </div>

              {detail && (
                <div className="text-sm text-foreground/85 mt-1">{detail}</div>
              )}

              {hasMetadata && (
                <button
                  onClick={() =>
                    setExpanded((prev) => ({
                      ...prev,
                      [event.id]: !prev[event.id],
                    }))
                  }
                  className="text-xs text-primary hover:underline mt-1 flex items-center gap-1"
                >
                  {isOpen ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                  {isOpen ? "Hide details" : "Show details"}
                </button>
              )}

              {isOpen && event.metadata && (
                <pre className="text-xs bg-muted rounded-lg p-3 mt-2 overflow-x-auto text-muted-foreground">
                  {JSON.stringify(event.metadata, null, 2)}
                </pre>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default PaymentEventTimeline;
