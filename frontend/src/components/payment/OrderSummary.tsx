import { Lock } from "lucide-react";
import type { PaymentIntent } from "@/types/index.types";
import { formatMoney } from "@/utils/helper";
import CountdownTimer from "../../components/CountdownTimer";

interface OrderSummaryProps {
  intent: PaymentIntent;
}

export function OrderSummary({ intent }: OrderSummaryProps) {
  return (
    <div className="bg-card border border-border rounded-2xl p-6 sticky top-8 shadow-sm">
      <div className="flex items-center justify-between mb-5">
        <h3 className="font-display text-lg font-semibold text-foreground">
          Order summary
        </h3>
      </div>

      <div className="space-y-3 mb-6">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Merchant</span>
          <span className="font-medium text-foreground">
            {intent.merchant?.businessName}
          </span>
        </div>

        <div className="flex justify-between items-baseline pt-3 border-t border-border">
          <span className="text-muted-foreground text-sm">Amount</span>
          <span className="font-display font-bold text-xl text-foreground tabular-nums">
            {intent.amount} {intent.currency}
          </span>
        </div>

        {intent.description && (
          <div className="flex justify-between text-sm pt-1">
            <span className="text-muted-foreground">Description</span>
            <span className="text-foreground text-right">
              {intent.description}
            </span>
          </div>
        )}
      </div>

      {intent.expiresAt && (
        <div className="mb-5">
          <CountdownTimer expiresAt={intent.expiresAt} />
        </div>
      )}

      <div className="border-t border-border pt-4">
        <div className="flex items-center text-success text-xs font-medium">
          <Lock className="w-3.5 h-3.5 mr-1.5" />
          <span>Secured by EBINUM</span>
        </div>
      </div>
    </div>
  );
}
