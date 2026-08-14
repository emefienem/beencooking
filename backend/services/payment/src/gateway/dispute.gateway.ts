import Stripe from "stripe";
import { StripeService } from "@shared/domain/payments/stripe.service";

export interface DisputeGateway {
  retrieveDispute(gatewayDisputeId: string): Promise<Stripe.Dispute>;
}

/**
 * Unlike refunds, disputes are never *created* through this gateway — in
 * LIVE mode a dispute always originates from Stripe (customer -> bank ->
 * card network -> Stripe -> `charge.dispute.created` webhook), never from a
 * merchant request. This gateway exists for reconciliation: re-fetching a
 * dispute's current status from Stripe if you ever need to double-check
 * what your local `Dispute` row says against Stripe's live state.
 */
export class StripeDisputeGateway implements DisputeGateway {
  constructor(private stripeService: StripeService) {}

  retrieveDispute(gatewayDisputeId: string): Promise<Stripe.Dispute> {
    return this.stripeService.retrieveDispute(gatewayDisputeId);
  }
}
