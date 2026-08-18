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
        amount: number;
        currency: Currency;
        internalRefundId: string;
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
export declare class StripeRefundGateway implements RefundGateway {
    private stripeService;
    constructor(stripeService: StripeService);
    createRefund(params: {
        chargeId: string;
        amount: number;
        currency: Currency;
        internalRefundId: string;
        reason?: string;
    }): Promise<RefundGatewayResult>;
}
/**
 * TEST: no real money moves, so refunds are always immediate and successful —
 * matches the existing simulated behavior used elsewhere in TEST rails.
 */
export declare class SimulatedRefundGateway implements RefundGateway {
    createRefund(): Promise<RefundGatewayResult>;
}
