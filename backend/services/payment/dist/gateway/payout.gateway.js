"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SimulatedPayoutGateway = exports.StripePayoutGateway = void 0;
/** LIVE: real Stripe Connect money movement. */
class StripePayoutGateway {
    constructor(stripeService) {
        this.stripeService = stripeService;
    }
    async createTransfer(params) {
        const result = await this.stripeService.createTransfer({
            connectedAccountId: params.connectedAccountId,
            amount: params.amount,
            currency: params.currency,
            idempotencyKey: `transfer:${params.internalPayoutId}`,
        });
        return {
            success: result.success,
            status: result.success ? "succeeded" : "failed",
            stripeTransferId: result.stripeTransferId,
            failureReason: result.failureReason,
        };
    }
    async createConnectedAccountPayout(params) {
        const result = await this.stripeService.createConnectedAccountPayout({
            connectedAccountId: params.connectedAccountId,
            amount: params.amount,
            currency: params.currency,
            idempotencyKey: `payout:${params.internalPayoutId}`,
        });
        return {
            success: result.success,
            status: result.status,
            stripePayoutId: result.stripePayoutId,
            failureReason: result.failureReason,
        };
    }
    async lookupTransferByInternalId(internalPayoutId) {
        return this.stripeService.lookupTransferByIdempotencyKey(`transfer:${internalPayoutId}`);
    }
    async lookupPayoutByInternalId(connectedAccountId, internalPayoutId) {
        const result = await this.stripeService.lookupPayoutByIdempotencyKey(connectedAccountId, `payout:${internalPayoutId}`);
        return result;
    }
    async retrievePayout(connectedAccountId, stripePayoutId) {
        const payout = await this.stripeService.retrieveConnectedAccountPayout(connectedAccountId, stripePayoutId);
        return payout;
    }
}
exports.StripePayoutGateway = StripePayoutGateway;
class SimulatedPayoutGateway {
    async createTransfer(params) {
        return {
            success: true,
            status: "succeeded",
            stripeTransferId: `sim_transfer_${params.internalPayoutId}`,
        };
    }
    async createConnectedAccountPayout(params) {
        return {
            success: true,
            status: "paid",
            stripePayoutId: `sim_payout_${params.internalPayoutId}`,
        };
    }
    async lookupTransferByInternalId(internalPayoutId) {
        return { id: `sim_transfer_${internalPayoutId}` };
    }
    async lookupPayoutByInternalId(_connectedAccountId, internalPayoutId) {
        return { id: `sim_payout_${internalPayoutId}`, status: "paid" };
    }
    async retrievePayout(_connectedAccountId, stripePayoutId) {
        return { id: stripePayoutId, status: "paid" };
    }
}
exports.SimulatedPayoutGateway = SimulatedPayoutGateway;
