import type { ReactNode } from "react";
import { Bell, Lock, Landmark, ShieldCheck, User } from "lucide-react";

const nav = [
  { label: "Overview", to: "/dashboard/settings", icon: Bell },
  { label: "Profile", to: "/dashboard/settings/profile", icon: User },
  { label: "Verification", to: "/dashboard/settings/kyc", icon: ShieldCheck },
  { label: "Security", to: "/dashboard/settings/security", icon: Lock },
  { label: "Withdrawal", to: "/dashboard/settings/payout", icon: Landmark },
] as const;

export function SettingsShell({ children }: { children: ReactNode }) {
  const currentPath =
    typeof window !== "undefined" ? window.location.pathname : "";

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-9 lg:grid-cols-[210px_1fr]">
        <nav className="hidden lg:block">
          <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            Settings
          </p>

          <ul className="space-y-0.5">
            {nav.map((item) => {
              const isActive = currentPath === item.to;

              return (
                <li key={item.to}>
                  <a
                    href={item.to}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h1>

        <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>
      </div>

      {action}
    </div>
  );
}

export function Card({
  title,
  description,
  children,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      {title ? (
        <header className="border-b border-border px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-foreground">
            {title}
          </h2>

          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {description}
            </p>
          ) : null}
        </header>
      ) : null}

      {children}
    </section>
  );
}

export function FieldRow({
  label,
  value,
  empty,
  action,
}: {
  label: string;
  value?: string | null;
  empty?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 last:border-b-0">
      <div className="min-w-0">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </p>

        <p
          className={`mt-1 truncate text-sm ${
            value ? "text-foreground" : "text-muted-foreground italic"
          }`}
        >
          {value || empty || "Not provided"}
        </p>
      </div>

      {action}
    </div>
  );
}
