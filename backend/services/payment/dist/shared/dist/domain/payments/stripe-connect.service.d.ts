import Stripe from "stripe";
import { ShardRouter } from "../../database/shard-router";
import { StripeService } from "../../domain/payments/stripe.service";
export declare class StripeConnectService {
    private stripeService;
    private shardRouter;
    private appBaseUrl;
    constructor(stripeService: StripeService, shardRouter: ShardRouter, appBaseUrl: string);
    ensureConnectedAccount(userId: string, merchantId: string): Promise<string>;
    createOnboardingLink(userId: string, merchantId: string): Promise<string>;
    createAccountUpdateLink(userId: string, merchantId: string): Promise<string>;
    /** Called from the account.updated Connect webhook — the only reliable
     *  completion signal. The return_url redirect only means the merchant
     *  exited the flow, not that requirements are satisfied. */
    syncAccountStatus(account: Stripe.Account): Promise<void>;
    getConnectStatus(userId: string, merchantId: string): Promise<{
        stripeOnboardingStatus: import("../../generated/prisma").$Enums.StripeOnboardingStatus;
        stripeChargesEnabled: boolean;
        stripePayoutsEnabled: boolean;
        stripeDetailsSubmitted: boolean;
        payoutBankLast4: string | null;
        payoutBankName: string | null;
    }>;
}
//# sourceMappingURL=stripe-connect.service.d.ts.map