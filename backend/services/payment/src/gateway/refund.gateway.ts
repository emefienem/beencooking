import { Currency } from "@shared/generated/prisma";
import { StripeService } from "@shared/domain/payments/stripe.service";

export interface RefundGatewayResult {
  success: boolean;
  status: "pending" | "succeeded" | "failed";
  gatewayRefundId?: string;
  failureReason?: string;
}

export interface RefundGateway {
  createRefund(params: {
    chargeId: string;
    amount: number; // major units (e.g. 12.34 EUR) — gateway converts as needed
    currency: Currency;
    internalRefundId: string; // used as the idempotency key
    reason?: string;
  }): Promise<RefundGatewayResult>;
}

/**
 * LIVE: Stripe is the source of truth for card movement. This must be called
 * BEFORE any local DB write. If this resolves "failed", the caller must not
 * create a Refund row or touch the merchant balance — imagine EBINUM says
 * refund succeeded but Stripe says refund failed; now the balance is wrong.
 * A "pending" result (rare for card refunds, more common for other rails)
 * means: write a PENDING row, don't move the balance yet, and let the
 * `refund.updated` webhook finalize it later via RefundService#finalizeRefund.
 */
export class StripeRefundGateway implements RefundGateway {
  constructor(private stripeService: StripeService) {}

  async createRefund(params: {
    chargeId: string;
    amount: number;
    currency: Currency;
    internalRefundId: string;
    reason?: string;
  }): Promise<RefundGatewayResult> {
    if (!params.chargeId) {
      throw new Error(
        "Cannot refund a LIVE transaction with no stripeChargeId on record",
      );
    }

    const result = await this.stripeService.createRefund({
      chargeId: params.chargeId,
      amount: params.amount,
      currency: params.currency,
      idempotencyKey: params.internalRefundId,
      reason: params.reason,
    });

    return {
      success: result.success,
      status: result.status,
      gatewayRefundId: result.stripeRefundId,
      failureReason: result.failureReason,
    };
  }
}

/**
 * TEST: no real money moves, so refunds are always immediate and successful —
 * matches the existing simulated behavior used elsewhere in TEST rails.
 */
export class SimulatedRefundGateway implements RefundGateway {
  async createRefund(): Promise<RefundGatewayResult> {
    return { success: true, status: "succeeded" };
  }
}
