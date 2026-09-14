import Stripe from "stripe";
import { Currency } from "../../generated/prisma";
import { PaymentFailureCode } from "../../types/index.types";
export interface StripeConfirmResult {
    success: boolean;
    status: "succeeded" | "requires_action" | "failed";
    stripePaymentIntentId: string;
    clientSecret?: string;
    chargeId?: string;
    failureCode?: PaymentFailureCode;
    failureReason?: string;
}
export interface StripeRefundResult {
    success: boolean;
    status: "pending" | "succeeded" | "failed";
    stripeRefundId: string;
    failureReason?: string;
}
export declare class StripeService {
    private stripe;
    constructor(secretKey: string);
    /** Stripe wants the smallest currency unit. EUR is 2-decimal — fine for the
     *  current EUR-only live scope. Revisit if a zero-decimal currency (JPY etc.)
     *  is ever added to Currency enum. */
    private toMinorUnits;
    createAndConfirmPaymentIntent(params: {
        amount: number;
        currency: Currency;
        paymentMethodId: string;
        internalPaymentIntentId: string;
        merchantId: string;
        returnUrl: string;
        offSession?: boolean;
    }): Promise<StripeConfirmResult>;
    retrievePaymentIntent(stripePaymentIntentId: string): Promise<StripeConfirmResult>;
    cancelPaymentIntent(stripePaymentIntentId: string, reason?: Stripe.PaymentIntentCancelParams.CancellationReason): Promise<Stripe.PaymentIntent>;
    createRefund(params: {
        chargeId: string;
        amount: number;
        currency: Currency;
        idempotencyKey: string;
        reason?: string;
    }): Promise<StripeRefundResult>;
    retrieveRefund(stripeRefundId: string): Promise<StripeRefundResult>;
    retrieveDispute(stripeDisputeId: string): Promise<Stripe.Dispute>;
    constructWebhookEvent(rawBody: Buffer, signature: string, webhookSecret: string): Stripe.Event;
    private mapPaymentIntent;
    private mapRefund;
    /** Stripe only accepts a fixed set of reason values — anything else must be
     *  omitted rather than sent as free text, or the API call fails outright. */
    private mapRefundReason;
    private mapDeclineCode;
    retrieveConnectedAccountPayout(connectedAccountId: string, payoutId: string): Promise<Stripe.Payout>;
    lookupTransferByIdempotencyKey(idempotencyKey: string): Promise<Stripe.Transfer | null>;
    lookupPayoutByIdempotencyKey(connectedAccountId: string, idempotencyKey: string): Promise<Stripe.Payout | null>;
    createConnectedAccount(params: {
        country: string;
        email?: string;
    }): Promise<Stripe.Account>;
    createAccountLink(params: {
        accountId: string;
        refreshUrl: string;
        returnUrl: string;
        type: Stripe.AccountLinkCreateParams.Type;
    }): Promise<Stripe.AccountLink>;
    retrieveConnectedAccount(accountId: string): Promise<Stripe.Account>;
    /** Platform balance -> connected account balance. */
    createTransfer(params: {
        connectedAccountId: string;
        amount: number;
        currency: Currency;
        idempotencyKey: string;
    }): Promise<{
        success: boolean;
        status: "succeeded";
        stripeTransferId: string;
        failureReason?: undefined;
    } | {
        success: boolean;
        status: "failed";
        failureReason: any;
        stripeTransferId?: undefined;
    }>;
    createConnectedAccountPayout(params: {
        connectedAccountId: string;
        amount: number;
        currency: Currency;
        idempotencyKey: string;
    }): Promise<{
        success: boolean;
        status: "pending" | "in_transit" | "paid" | "failed";
        stripePayoutId: string;
        failureReason?: string;
    }>;
}
//# sourceMappingURL=stripe.service.d.ts.map