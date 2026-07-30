"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StripeDisputeGateway = void 0;
/**
 * Unlike refunds, disputes are never *created* through this gateway — in
 * LIVE mode a dispute always originates from Stripe (customer -> bank ->
 * card network -> Stripe -> `charge.dispute.created` webhook), never from a
 * merchant request. This gateway exists for reconciliation: re-fetching a
 * dispute's current status from Stripe if you ever need to double-check
 * what your local `Dispute` row says against Stripe's live state.
 */
class StripeDisputeGateway {
    constructor(stripeService) {
        this.stripeService = stripeService;
    }
    retrieveDispute(gatewayDisputeId) {
        return this.stripeService.retrieveDispute(gatewayDisputeId);
    }
}
exports.StripeDisputeGateway = StripeDisputeGateway;
