import Stripe from "stripe";
import { Currency } from "@shared/generated/prisma";
import { PaymentFailureCode } from "src/types/payment.types";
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
    /**
     * LIVE refund path. Stripe moves the money — RefundService must not write
     * a SUCCEEDED Refund row unless this returns "succeeded" (or persist a
     * PENDING row + wait for the `refund.updated` webhook if "pending").
     */
    createRefund(params: {
        chargeId: string;
        amount: number;
        currency: Currency;
        idempotencyKey: string;
        reason?: string;
    }): Promise<StripeRefundResult>;
    retrieveDispute(stripeDisputeId: string): Promise<Stripe.Dispute>;
    constructWebhookEvent(rawBody: Buffer, signature: string, webhookSecret: string): Stripe.Event;
    private mapPaymentIntent;
    private mapRefund;
    /** Stripe only accepts a fixed set of reason values — anything else must be
     *  omitted rather than sent as free text, or the API call fails outright. */
    private mapRefundReason;
    private mapDeclineCode;
}
