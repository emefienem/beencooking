import { CheckCircle2 } from "lucide-react";
import type { ReactNode } from "react";
import ebinumLogo from "/logo.png";
/**
 * Fabricated ledger rows for the brand-panel signature animation.
 * Purely decorative — swap for a live feed later if you want, but
 * static, believable data reads better than obvious lorem-ipsum.
 */
const LEDGER_ROWS = [
  {
    label: "Payment received",
    detail: "Lagos, NG",
    amount: "+ ₦482,000",
    status: "settled",
  },
  {
    label: "Payout initiated",
    detail: "GTBank •• 4821",
    amount: "− ₦1,240,500",
    status: "processing",
  },
  {
    label: "Payment received",
    detail: "Nairobi, KE",
    amount: "+ KES 96,300",
    status: "settled",
  },
  {
    label: "Refund issued",
    detail: "Order #EB-88213",
    amount: "− $64.00",
    status: "settled",
  },
  {
    label: "Payment received",
    detail: "London, UK",
    amount: "+ £310.00",
    status: "settled",
  },
  {
    label: "Dispute opened",
    detail: "Order #EB-88190",
    amount: "$128.40",
    status: "review",
  },
  {
    label: "Payment received",
    detail: "Accra, GH",
    amount: "+ GHS 2,150",
    status: "settled",
  },
  {
    label: "Payout initiated",
    detail: "Zenith •• 0093",
    amount: "− ₦640,000",
    status: "processing",
  },
] as const;

const statusStyle: Record<string, string> = {
  settled: "bg-success/15 text-success",
  processing: "bg-gold/20 text-gold",
  review: "bg-destructive/15 text-destructive",
};

function LedgerTicker() {
  const rows = [...LEDGER_ROWS, ...LEDGER_ROWS]; // seamless loop
  return (
    <div className="relative h-full overflow-hidden mask-[linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]">
      <div className="ebinum-ledger-track flex flex-col gap-2.5">
        {rows.map((row, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 rounded-xl border border-sidebar-border/60 bg-sidebar-accent/40 px-4 py-3 backdrop-blur-sm"
          >
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-sidebar-foreground">
                {row.label}
              </p>
              <p className="text-[11.5px] text-sidebar-muted">{row.detail}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="font-mono text-[12.5px] tabular-nums text-sidebar-foreground">
                {row.amount}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${statusStyle[row.status]}`}
              >
                {row.status}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const Feature = ({ text }: { text: string }) => (
  <div className="flex items-start gap-3">
    <div className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sidebar-accent text-gold">
      <CheckCircle2 className="h-3.5 w-3.5" />
    </div>
    <p className="text-[14px] leading-relaxed text-sidebar-muted">{text}</p>
  </div>
);

interface AuthLayoutProps {
  children: ReactNode;
  /** Eyebrow shown above the panel title, e.g. "Security" */
  eyebrow?: string;
  panelTitle?: string;
  panelSubtitle?: string;
  features?: string[];
  /** Hide the ledger ticker for tighter flows like 2FA */
  showLedger?: boolean;
}

export default function AuthLayout({
  children,
  eyebrow = "EBINUM Payments",
  panelTitle = "Beyond payments, into intelligence",
  panelSubtitle,
  features = [
    "Accept payments globally, in the currencies your customers use",
    "Real-time analytics that show you what's actually happening",
    "Fraud protection tuned to your risk tolerance, not a blanket rule",
  ],
  showLedger = true,
}: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-background">
      <style>{`
        @keyframes ebinum-ledger-scroll {
          from { transform: translateY(0); }
          to { transform: translateY(-50%); }
        }
        .ebinum-ledger-track {
          animation: ebinum-ledger-scroll 32s linear infinite;
        }
        @keyframes ebinum-pulse-ring {
          0% { box-shadow: 0 0 0 0 oklch(0.78 0.13 85 / 0.45); }
          100% { box-shadow: 0 0 0 14px oklch(0.78 0.13 85 / 0); }
        }
        .ebinum-pulse-ring {
          animation: ebinum-pulse-ring 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .ebinum-ledger-track { animation: none; }
          .ebinum-pulse-ring { animation: none; }
        }
      `}</style>

      <div className="grid min-h-screen lg:grid-cols-2">
        {/* Brand panel */}
        <div className="relative hidden overflow-hidden bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-11">
          {/* ambient gradient wash */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(60% 50% at 15% 0%, oklch(0.32 0.09 165 / 0.55), transparent 60%), radial-gradient(40% 40% at 100% 100%, oklch(0.78 0.13 85 / 0.12), transparent 60%)",
            }}
          />

          <div className="relative z-10 flex items-center gap-3">
            <div className="relative">
              <div className="ebinum-pulse-ring grid h-11 w-11 place-items-center rounded-2xl bg-gold font-display text-lg font-bold text-gold-foreground">
                E
              </div>
            </div>
            <div>
              <p className="font-display text-lg font-bold tracking-tight text-sidebar-foreground">
                EBINUM Payments
              </p>
              <p className="text-[11px] uppercase tracking-[0.14em] text-sidebar-muted">
                {eyebrow}
              </p>
            </div>
          </div>

          <div className="relative z-10 my-10 space-y-6">
            <h1 className="font-display text-[28px] font-semibold leading-[1.15] tracking-tight text-sidebar-foreground">
              {panelTitle}
            </h1>
            {panelSubtitle && (
              <p className="text-[15px] leading-relaxed text-sidebar-muted">
                {panelSubtitle}
              </p>
            )}
            {features.length > 0 && (
              <div className="space-y-3.5 pt-1">
                {features.map((f) => (
                  <Feature key={f} text={f} />
                ))}
              </div>
            )}
          </div>

          {showLedger && (
            <div className="relative z-10 h-56">
              <LedgerTicker />
            </div>
          )}
        </div>

        {/* Form panel */}
        <div className="flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-105">
            {/* Mobile brand mark */}
            <div className="relative">
              <div className="ebinum-pulse-ring grid size-18 place-items-center rounded-2xl">
                <img
                  src={ebinumLogo}
                  alt="EBINUM"
                  className="size-18 rounded-2xl"
                />
              </div>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
