import { useState } from "react";
import { AlertTriangle, ShieldCheck, X } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface VerificationBannerProps {
  kycStatus: string;
  isVerified: boolean;
}

const DISMISS_KEY = "ebinum_kyc_banner_dismissed";

export function VerificationBanner({
  kycStatus,
  isVerified,
}: VerificationBannerProps) {
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem(DISMISS_KEY) === "true",
  );

  if (isVerified || kycStatus === "APPROVED" || dismissed) return null;

  const isPending = ["PENDING", "IN_REVIEW", "SUBMITTED"].includes(kycStatus);

  return (
    <div
      data-tour="verify-banner"
      className="flex items-center justify-between gap-4 border-b border-gold/30 bg-gold/10 px-5 py-2.5"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {isPending ? (
          <ShieldCheck className="h-4 w-4 shrink-0 text-gold" />
        ) : (
          <AlertTriangle className="h-4 w-4 shrink-0 text-gold" />
        )}
        <p className="truncate text-[13px] font-medium text-foreground">
          {isPending
            ? "Your business verification is under review. We'll notify you once it's approved."
            : "Verify your business to unlock live payments and higher limits."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {!isPending && (
          <button
            onClick={() => navigate("/dashboard/settings/kyc")}
            className="rounded-lg bg-gold px-3 py-1.5 text-[12px] font-semibold text-gold-foreground transition hover:bg-gold/90"
          >
            Complete verification
          </button>
        )}
        <button
          onClick={() => {
            sessionStorage.setItem(DISMISS_KEY, "true");
            setDismissed(true);
          }}
          aria-label="Dismiss"
          className="grid h-6 w-6 place-items-center rounded-md text-muted-foreground hover:bg-black/5 hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
