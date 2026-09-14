const PROVIDER_STYLE: Record<string, { label: string; className: string }> = {
  STRIPE: { label: "Stripe", className: "bg-[#635BFF]/10 text-[#635BFF]" },
  ADYEN: { label: "Adyen", className: "bg-[#0ABF53]/10 text-[#0ABF53]" },
};

export function ProviderBadge({ provider }: { provider: string | null }) {
  if (!provider)
    return <span className="text-xs text-muted-foreground">—</span>;
  const style = PROVIDER_STYLE[provider] ?? {
    label: provider,
    className: "bg-muted text-muted-foreground",
  };
  return (
    <span
      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${style.className}`}
    >
      {style.label}
    </span>
  );
}
