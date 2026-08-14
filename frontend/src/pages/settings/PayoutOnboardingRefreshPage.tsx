import api from "@/api/client";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

export default function PayoutOnboardingRefreshPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await api.createPayoutOnboardingLink();

        if (!cancelled) {
          // Leave the app and return to Stripe's hosted onboarding flow.
          window.location.href = response.data.data.url;
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(
            err?.response?.data?.message ??
              "Could not restart the onboarding process.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div>
        <p>{error}</p>

        <button
          onClick={() =>
            navigate("/dashboard/settings/payouts", { replace: true })
          }
          className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground"
        >
          Back to Payouts
        </button>
      </div>
    );
  }

  return <div>Your onboarding link expired — starting a new one…</div>;
}
