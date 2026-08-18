import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

export default function PaymentCompletePage() {
  const navigate = useNavigate();

  useEffect(() => {
    navigate("/", { replace: true });
  }, [navigate]);

  return (
    <div className="mx-auto max-w-2xl p-6 text-sm text-muted-foreground">
      Payment successful
    </div>
  );
}
