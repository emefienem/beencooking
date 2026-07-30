"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SimulatedRefundGateway = exports.StripeRefundGateway = void 0;
/**
 * LIVE: Stripe is the source of truth for card movement. This must be called
 * BEFORE any local DB write. If this resolves "failed", the caller must not
 * create a Refund row or touch the merchant balance — imagine EBINUM says
 * refund succeeded but Stripe says refund failed; now the balance is wrong.
 * A "pending" result (rare for card refunds, more common for other rails)
 * means: write a PENDING row, don't move the balance yet, and let the
 * `refund.updated` webhook finalize it later via RefundService#finalizeRefund.
 */
class StripeRefundGateway {
    constructor(stripeService) {
        this.stripeService = stripeService;
    }
    async createRefund(params) {
        if (!params.chargeId) {
            throw new Error("Cannot refund a LIVE transaction with no stripeChargeId on record");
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
exports.StripeRefundGateway = StripeRefundGateway;
/**
 * TEST: no real money moves, so refunds are always immediate and successful —
 * matches the existing simulated behavior used elsewhere in TEST rails.
 */
class SimulatedRefundGateway {
    async createRefund() {
        return { success: true, status: "succeeded" };
    }
}
exports.SimulatedRefundGateway = SimulatedRefundGateway;
