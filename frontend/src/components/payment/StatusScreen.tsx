import type { ReactNode } from "react";
import { CheckCircle, XCircle } from "lucide-react";

type Variant = "success" | "failure" | "neutral";

interface StatusScreenProps {
  variant: Variant;
  title: string;
  message: ReactNode;
  details?: ReactNode;
  primaryAction?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
  note?: ReactNode;
}

const iconWrapClass: Record<Variant, string> = {
  success: "bg-success/12",
  failure: "bg-destructive/12",
  neutral: "bg-muted",
};

export function StatusScreen({
  variant,
  title,
  message,
  details,
  primaryAction,
  secondaryAction,
  note,
}: StatusScreenProps) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl shadow-sm p-8 max-w-md w-full text-center">
        <div
          className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 ${iconWrapClass[variant]}`}
        >
          {variant === "success" ? (
            <CheckCircle className="w-8 h-8 text-success" />
          ) : variant === "failure" ? (
            <XCircle className="w-8 h-8 text-destructive" />
          ) : (
            <XCircle className="w-8 h-8 text-muted-foreground" />
          )}
        </div>

        <h2 className="font-display text-2xl font-bold text-foreground mb-2">
          {title}
        </h2>
        <p className="text-muted-foreground mb-6 text-sm">{message}</p>

        {note}

        {details && (
          <div className="bg-surface rounded-xl border border-border p-4 mb-6">
            {details}
          </div>
        )}

        {primaryAction && (
          <button
            onClick={primaryAction.onClick}
            className="w-full bg-primary text-primary-foreground py-3 rounded-xl font-semibold hover:bg-primary/92 transition"
          >
            {primaryAction.label}
          </button>
        )}

        {secondaryAction && (
          <button
            onClick={secondaryAction.onClick}
            className="w-full mt-3 border border-border text-foreground py-3 rounded-xl font-semibold hover:bg-accent transition"
          >
            {secondaryAction.label}
          </button>
        )}
      </div>
    </div>
  );
}
