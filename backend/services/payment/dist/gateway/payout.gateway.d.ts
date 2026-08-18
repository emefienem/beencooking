import { StripeService } from "@shared/domain/payments/stripe.service";
import { Currency } from "@shared/generated/prisma";
export interface TransferResult {
    success: boolean;
    status: "succeeded" | "failed";
    stripeTransferId?: string;
    failureReason?: string;
}
export interface ConnectedAccountPayoutResult {
    success: boolean;
    status: "pending" | "in_transit" | "paid" | "failed";
    stripePayoutId?: string;
    failureReason?: string;
}
export interface PayoutGateway {
    createTransfer(params: {
        connectedAccountId: string;
        amount: number;
        currency: Currency;
        internalPayoutId: string;
    }): Promise<TransferResult>;
    createConnectedAccountPayout(params: {
        connectedAccountId: string;
        amount: number;
        currency: Currency;
        internalPayoutId: string;
    }): Promise<ConnectedAccountPayoutResult>;
    lookupTransferByInternalId(internalPayoutId: string): Promise<{
        id: string;
    } | null>;
    lookupPayoutByInternalId(connectedAccountId: string, internalPayoutId: string): Promise<{
        id: string;
        status: string;
        failure_code?: string | null;
    } | null>;
    retrievePayout(connectedAccountId: string, stripePayoutId: string): Promise<{
        id: string;
        status: string;
        failure_code?: string | null;
    }>;
}
/** LIVE: real Stripe Connect money movement. */
export declare class StripePayoutGateway implements PayoutGateway {
    private stripeService;
    constructor(stripeService: StripeService);
    createTransfer(params: {
        connectedAccountId: string;
        amount: number;
        currency: Currency;
        internalPayoutId: string;
    }): Promise<TransferResult>;
    createConnectedAccountPayout(params: {
        connectedAccountId: string;
        amount: number;
        currency: Currency;
        internalPayoutId: string;
    }): Promise<ConnectedAccountPayoutResult>;
    lookupTransferByInternalId(internalPayoutId: string): Promise<{
        id: string;
    } | null>;
    lookupPayoutByInternalId(connectedAccountId: string, internalPayoutId: string): Promise<{
        id: string;
        status: string;
        failure_code?: string | null;
    } | null>;
    retrievePayout(connectedAccountId: string, stripePayoutId: string): Promise<any>;
}
export declare class SimulatedPayoutGateway implements PayoutGateway {
    createTransfer(params: {
        connectedAccountId: string;
        amount: number;
        currency: Currency;
        internalPayoutId: string;
    }): Promise<TransferResult>;
    createConnectedAccountPayout(params: {
        connectedAccountId: string;
        amount: number;
        currency: Currency;
        internalPayoutId: string;
    }): Promise<ConnectedAccountPayoutResult>;
    lookupTransferByInternalId(internalPayoutId: string): Promise<{
        id: string;
    }>;
    lookupPayoutByInternalId(_connectedAccountId: string, internalPayoutId: string): Promise<{
        id: string;
        status: string;
    }>;
    retrievePayout(_connectedAccountId: string, stripePayoutId: string): Promise<{
        id: string;
        status: string;
    }>;
}
