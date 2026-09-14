import { Link } from "react-router-dom";
import { ShieldCheck, User, Lock, Bell, ChevronRight } from "lucide-react";

export default function SettingsPage() {
  const sections = [
    {
      title: "Profile",
      description: "Manage your account information.",
      icon: User,
      href: "/dashboard/settings/profile",
    },
    {
      title: "Business verification",
      description: "Complete KYC to unlock live payments.",
      icon: ShieldCheck,
      href: "/dashboard/settings/kyc",
    },
    {
      title: "Security",
      description: "Password and authentication settings.",
      icon: Lock,
      href: "/dashboard/settings/security",
    },
    {
      title: "Provider",
      description: "Configure your provider",
      icon: Bell,
      href: "/dashboard/settings/provider",
    },
    {
      title: "Withdrawal",
      description: "Create and get your withdrawal payouts",
      icon: Bell,
      href: "/dashboard/settings/payout",
    },
    {
      title: "Notifications",
      description: "Email and webhook notifications.",
      icon: Bell,
      disabled: true,
    },
  ];

  return (
    <div className="w-full">
      <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
        Settings
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Manage your business account and platform preferences.
      </p>

      <div className="mt-7 grid gap-3">
        {sections.map((section) => {
          const Icon = section.icon;

          if (section.disabled) {
            return (
              <div
                key={section.title}
                className="flex items-center justify-between rounded-2xl border border-border bg-card p-5 opacity-55"
              >
                <div className="flex items-center gap-4">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-medium text-foreground">
                      {section.title}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {section.description}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-muted-foreground bg-muted px-2.5 py-1 rounded-full">
                  Coming soon
                </span>
              </div>
            );
          }

          return (
            <Link
              key={section.title}
              to={section.href!}
              className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 transition hover:border-secondary/40 hover:shadow-sm"
            >
              <div className="flex items-center gap-4">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-medium text-foreground">
                    {section.title}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {section.description}
                  </p>
                </div>
              </div>

              <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-secondary" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
