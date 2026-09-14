import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  ChevronsLeft,
  CreditCard,
  DollarSign,
  Home,
  Key,
  LogOut,
  Receipt,
  RotateCcw,
  Scale,
  Settings,
  Shield,
  Webhook,
  CheckCircle,
  CircleQuestionMark,
  Box,
} from "lucide-react";
import { cn } from "@/lib/utils";
import api from "@/api/client";
import { useNavigate } from "react-router-dom";
import { hardLogout } from "@/api/hardLogout";
import { IS_DEMO } from "@/config/app";

type NavItem = {
  id: string;
  name: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
};

const groups: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [
      { id: "dashboard", name: "Dashboard", icon: Home, path: "" },
      {
        id: "transactions",
        name: "Transactions",
        icon: Receipt,
        path: "transactions",
      },
      {
        id: "analytics",
        name: "Analytics",
        icon: BarChart3,
        path: "analytics",
      },
      {
        id: "products",
        name: "Product Catalog",
        icon: Box,
        path: "products",
      },
    ],
  },
  {
    label: "Payments",
    items: [
      {
        id: "payment-link",
        name: "Payment Links",
        icon: CreditCard,
        path: "payment-link",
      },
      {
        id: "subscriptions",
        name: "Subscriptions",
        icon: CreditCard,
        path: "subscriptions",
      },
      { id: "refunds", name: "Refunds", icon: RotateCcw, path: "refunds" },
      {
        id: "dispute",
        name: "Disputes",
        icon: Scale,
        path: "dispute",
      },
      { id: "savings", name: "Savings", icon: DollarSign, path: "savings" },
    ],
  },
  {
    label: "Developers",
    items: [
      {
        id: "risk",
        name: "Risk Intelligence",
        icon: Shield,
        path: "risk-intelligence",
      },
      { id: "api-keys", name: "API Keys", icon: Key, path: "api-keys" },
      { id: "webhooks", name: "Webhooks", icon: Webhook, path: "webhooks" },
    ],
  },

  {
    label: "Settings",
    items: [
      {
        id: "audit-logs",
        name: "Audit Logs",
        icon: Activity,
        path: "audit-logs",
      },
    ],
  },
];

export function DashboardSidebar({
  active = "dashboard",
}: {
  active?: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [merchant, setMerchant] = useState<any>(null);
  const [environment, setEnvironment] = useState(api.getEnvironment());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const navigate = useNavigate();

  // const { data: openDisputeCount } = useQuery({
  //   queryKey: ["open-dispute-count", merchant?.id, environment],
  //   queryFn: () => api.getOpenDisputeCount(),
  //   enabled: !!merchant?.id,
  //   refetchInterval: 30_000,
  // });

  useEffect(() => {
    loadMerchant();
  }, []);

  const loadMerchant = async () => {
    try {
      const merchantData = await api.getMerchant();

      setMerchant(merchantData);
      setEnvironment(api.getEnvironment());
    } catch (err) {
      console.error(err);
    }
  };

  const handleSwitch = async (newEnv: "test" | "live") => {
    if (newEnv === environment) return;

    setLoading(true);
    setError("");

    try {
      await api.setEnvironment(newEnv);
      setEnvironment(newEnv);

      window.location.reload();
    } catch (err: any) {
      setError(err.message || "Failed to switch environment");
      setLoading(false);
    }
  };

  const canUseLive = merchant?.canUseLive || false;
  const isVerified = merchant?.isVerified || false;
  const kycStatus = merchant?.kycStatus || "NOT_STARTED";

  if (error) return <div>Cannot switch</div>;
  return (
    <aside
      className={cn(
        "sticky top-0 flex h-screen shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-300 ease-out",
        collapsed ? "w-19" : "w-66",
      )}
    >
      {/* Brand */}
      <div className="flex h-16 items-center gap-3 px-5">
        {/* <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold text-gold-foreground font-display font-bold">
          E
        </div> */}
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="font-display text-[15px] font-bold tracking-tight">
              EBINUM
            </div>
            <div className="truncate text-[11px] text-sidebar-muted">
              Merchant
            </div>
          </div>
        )}
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <ChevronsLeft
            className={cn(
              "h-4 w-4 transition-transform",
              collapsed && "rotate-180",
            )}
          />
        </button>
      </div>

      {/* Env switcher */}
      {/* <div className="px-3">
        <div
          data-tour="env-switcher"
          className={cn(
            "rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-1",
            collapsed && "p-0.5",
          )}
        >
          <div
            className={cn(
              "grid gap-1",
              collapsed ? "grid-cols-1" : "grid-cols-2",
            )}
          >
            {(["sandbox", "live"] as const).map((mode) => {
              const isSandbox = mode === "sandbox";
              const env = isSandbox ? "test" : "live";
              const isActive = environment === env;
              const disabled = loading || (!isSandbox && !canUseLive);
              return (
                <button
                  key={mode}
                  onClick={() => handleSwitch(env)}
                  disabled={disabled}
                  title={
                    !isSandbox && !canUseLive
                      ? "Complete KYC verification to access Live mode"
                      : undefined
                  }
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition",

                    isActive &&
                      isSandbox &&
                      "bg-gold text-gold-foreground shadow-sm",

                    isActive &&
                      !isSandbox &&
                      "bg-success text-success-foreground shadow-sm",

                    !isActive &&
                      !disabled &&
                      "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground",

                    disabled && "cursor-not-allowed opacity-40",
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      isActive
                        ? isSandbox
                          ? "bg-gold-foreground"
                          : "bg-success-foreground"
                        : "bg-sidebar-muted",
                    )}
                  />

                  {!collapsed && (isSandbox ? "Sandbox" : "Live")}
                </button>
              );
            })}
          </div>
        </div>
        {!collapsed && (
          <div
            className={cn(
              "mt-3 rounded-lg border p-3",
              environment === "test"
                ? "border-gold/30 bg-gold/10"
                : canUseLive
                  ? "border-green-500/30 bg-green-500/10"
                  : "border-yellow-500/30 bg-yellow-500/10",
            )}
          >
            {environment === "test" ? (
              <>
                <p className="text-xs font-semibold text-gold">
                  Sandbox Environment
                </p>

                <p className="mt-1 text-[11px] leading-relaxed text-sidebar-muted">
                  Test EBINUM in action. No real payments or funds are
                  processed.
                </p>
              </>
            ) : canUseLive ? (
              <>
                <p className="text-xs font-semibold text-green-400">
                  Live Environment
                </p>

                <p className="mt-1 text-[11px] leading-relaxed text-sidebar-muted">
                  Real customers. Real payments. Transactions are processed
                  using live credentials.
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-semibold text-yellow-300">
                  Live Mode Locked
                </p>

                <p className="mt-1 text-[11px] leading-relaxed text-sidebar-muted">
                  {!isVerified && kycStatus !== "APPROVED"
                    ? "Complete KYC verification to enable live payment processing."
                    : "Your KYC is under review. Live mode will become available once approved."}
                </p>
              </>
            )}
          </div>
        )}
      </div> */}
      <div className="px-3">
        {IS_DEMO ? (
          <>
            {/* Demo: Sandbox only */}
            <div
              data-tour="env-switcher"
              className={cn(
                "rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-1",
                collapsed && "p-0.5",
              )}
            >
              <div className="flex items-center justify-center gap-1.5 rounded-md bg-gold px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gold-foreground shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-gold-foreground" />

                {!collapsed && "Sandbox"}
              </div>
            </div>

            {!collapsed && (
              <div className="mt-3 rounded-lg border border-gold/30 bg-gold/10 p-3">
                <p className="text-xs font-semibold text-gold">
                  Demo Environment
                </p>

                <p className="mt-1 text-[11px] leading-relaxed text-sidebar-muted">
                  Explore EBINUM using simulated payments. No real funds are
                  processed.
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Production: Sandbox / Live */}
            <div
              data-tour="env-switcher"
              className={cn(
                "rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-1",
                collapsed && "p-0.5",
              )}
            >
              <div
                className={cn(
                  "grid gap-1",
                  collapsed ? "grid-cols-1" : "grid-cols-2",
                )}
              >
                {(["sandbox", "live"] as const).map((mode) => {
                  const isSandbox = mode === "sandbox";
                  const env = isSandbox ? "test" : "live";
                  const isActive = environment === env;
                  const disabled = loading || (!isSandbox && !canUseLive);

                  return (
                    <button
                      key={mode}
                      onClick={() => handleSwitch(env)}
                      disabled={disabled}
                      title={
                        !isSandbox && !canUseLive
                          ? "Complete KYC verification to access Live mode"
                          : undefined
                      }
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition",

                        isActive &&
                          isSandbox &&
                          "bg-gold text-gold-foreground shadow-sm",

                        isActive &&
                          !isSandbox &&
                          "bg-success text-success-foreground shadow-sm",

                        !isActive &&
                          !disabled &&
                          "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground",

                        disabled && "cursor-not-allowed opacity-40",
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isActive
                            ? isSandbox
                              ? "bg-gold-foreground"
                              : "bg-success-foreground"
                            : "bg-sidebar-muted",
                        )}
                      />

                      {!collapsed && (isSandbox ? "Sandbox" : "Live")}
                    </button>
                  );
                })}
              </div>
            </div>

            {!collapsed && (
              <div
                className={cn(
                  "mt-3 rounded-lg border p-3",
                  environment === "test"
                    ? "border-gold/30 bg-gold/10"
                    : canUseLive
                      ? "border-green-500/30 bg-green-500/10"
                      : "border-yellow-500/30 bg-yellow-500/10",
                )}
              >
                {environment === "test" ? (
                  <>
                    <p className="text-xs font-semibold text-gold">
                      Sandbox Environment
                    </p>

                    <p className="mt-1 text-[11px] leading-relaxed text-sidebar-muted">
                      Test EBINUM in action. No real payments or funds are
                      processed.
                    </p>
                  </>
                ) : canUseLive ? (
                  <>
                    <p className="text-xs font-semibold text-green-400">
                      Live Environment
                    </p>

                    <p className="mt-1 text-[11px] leading-relaxed text-sidebar-muted">
                      Real customers. Real payments. Transactions are processed
                      using live credentials.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-semibold text-yellow-300">
                      Live Mode Locked
                    </p>

                    <p className="mt-1 text-[11px] leading-relaxed text-sidebar-muted">
                      {!isVerified && kycStatus !== "APPROVED"
                        ? "Complete KYC verification to enable live payment processing."
                        : "Your KYC is under review. Live mode will become available once approved."}
                    </p>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Nav */}
      <nav className="mt-4 flex-1 overflow-y-auto px-3 pb-4 scrollbar-hide">
        {groups.map((group) => (
          <div key={group.label} className="mb-5">
            {!collapsed && (
              <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-muted/80">
                {group.label}
              </div>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === active;
                // const badge =
                //   item.id === "dispute" ? openDisputeCount : item.badge;

                return (
                  <li key={item.id}>
                    <button
                      data-tour={`nav-${item.id}`}
                      onClick={() => navigate(`/dashboard/${item.path}`)}
                      title={collapsed ? item.name : undefined}
                      className={cn(
                        "group relative flex w-full items-center gap-3 rounded-md px-2 py-2 text-[13px] font-medium transition",
                        isActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "text-sidebar-muted hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                      )}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-gold" />
                      )}
                      <Icon className="h-4.5 w-4.5 shrink-0" />
                      {!collapsed && (
                        <>
                          <span className="flex-1 text-left">{item.name}</span>
                          {/* {badge !== undefined &&
                            badge !== null &&
                            Number(badge) > 0 && (
                              <span className="rounded-full bg-gold/15 px-1.5 py-0.5 text-[10px] font-semibold text-gold">
                                {badge}
                              </span>
                            )} */}
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer / user */}
      <div className="border-t border-sidebar-border p-3">
        <div
          className={cn(
            "flex items-center gap-3 rounded-lg p-2",
            !collapsed && "bg-sidebar-accent/40",
          )}
        >
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold text-gold-foreground text-[12px] font-bold">
            {merchant?.businessName?.charAt(0)?.toUpperCase()}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-semibold text-sidebar-foreground">
                {merchant?.businessName}
              </div>
              {merchant?.isVerified ? (
                <div className="flex items-center gap-1 text-[10px] text-sidebar-muted">
                  <CheckCircle className="h-3 w-3 text-success" />
                  KYC verified
                </div>
              ) : (
                <div className="flex items-center gap-1 text-[10px] text-sidebar-muted">
                  <CircleQuestionMark className="h-3 w-3 text-success" />
                  KYC pending
                </div>
              )}
            </div>
          )}
          {!collapsed && (
            <button
              onClick={() => navigate("/dashboard/settings")}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              aria-label="Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          onClick={() => setShowLogoutDialog(true)}
          className={cn(
            "mt-1 flex w-full items-center gap-3 rounded-md px-2 py-2 text-[12px] font-medium text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground",
          )}
          title={collapsed ? "Log out" : undefined}
        >
          <LogOut className="h-4 w-4" />
          {!collapsed && "Log out"}
        </button>
      </div>
      {showLogoutDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          onClick={() => setShowLogoutDialog(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-4">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive">
                <LogOut className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Log out?
                </h2>

                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Are you sure you want to log out of your EBINUM merchant
                  account?
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLogoutDialog(false)}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={hardLogout}
                className="rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground transition hover:opacity-90 cursor-pointer"
              >
                Log out
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
