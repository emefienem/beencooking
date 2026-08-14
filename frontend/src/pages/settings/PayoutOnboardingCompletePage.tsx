import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

export default function PayoutOnboardingCompletePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ["merchant", "payout-account"] });
    navigate("/dashboard/settings/payouts", { replace: true });
  }, [navigate, queryClient]);

  return (
    <div className="mx-auto max-w-2xl p-6 text-sm text-muted-foreground">
      Finishing up…
    </div>
  );
}
