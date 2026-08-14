// backend/services/payment/src/gateway/payout.gateway.ts
import { StripeService } from "@shared/domain/payments/stripe.service";
import { Currency } from "@shared/generated/prisma";
import Stripe from "stripe";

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

  lookupTransferByInternalId(
    internalPayoutId: string,
  ): Promise<{ id: string } | null>;

  lookupPayoutByInternalId(
    connectedAccountId: string,
    internalPayoutId: string,
  ): Promise<{
    id: string;
    status: string;
    failure_code?: string | null;
  } | null>;

  retrievePayout(
    connectedAccountId: string,
    stripePayoutId: string,
  ): Promise<{ id: string; status: string; failure_code?: string | null }>;
}

/** LIVE: real Stripe Connect money movement. */
export class StripePayoutGateway implements PayoutGateway {
  constructor(private stripeService: StripeService) {}

  async createTransfer(params: {
    connectedAccountId: string;
    amount: number;
    currency: Currency;
    internalPayoutId: string;
  }): Promise<TransferResult> {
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

  async createConnectedAccountPayout(params: {
    connectedAccountId: string;
    amount: number;
    currency: Currency;
    internalPayoutId: string;
  }): Promise<ConnectedAccountPayoutResult> {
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

  async lookupTransferByInternalId(
    internalPayoutId: string,
  ): Promise<{ id: string } | null> {
    return this.stripeService.lookupTransferByIdempotencyKey(
      `transfer:${internalPayoutId}`,
    );
  }

  async lookupPayoutByInternalId(
    connectedAccountId: string,
    internalPayoutId: string,
  ): Promise<{
    id: string;
    status: string;
    failure_code?: string | null;
  } | null> {
    const result = await this.stripeService.lookupPayoutByIdempotencyKey(
      connectedAccountId,
      `payout:${internalPayoutId}`,
    );
    return result as any;
  }

  async retrievePayout(connectedAccountId: string, stripePayoutId: string) {
    const payout = await this.stripeService.retrieveConnectedAccountPayout(
      connectedAccountId,
      stripePayoutId,
    );
    return payout as any;
  }
}

export class SimulatedPayoutGateway implements PayoutGateway {
  async createTransfer(params: {
    connectedAccountId: string;
    amount: number;
    currency: Currency;
    internalPayoutId: string;
  }): Promise<TransferResult> {
    return {
      success: true,
      status: "succeeded",
      stripeTransferId: `sim_transfer_${params.internalPayoutId}`,
    };
  }

  async createConnectedAccountPayout(params: {
    connectedAccountId: string;
    amount: number;
    currency: Currency;
    internalPayoutId: string;
  }): Promise<ConnectedAccountPayoutResult> {
    return {
      success: true,
      status: "paid",
      stripePayoutId: `sim_payout_${params.internalPayoutId}`,
    };
  }

  async lookupTransferByInternalId(internalPayoutId: string) {
    return { id: `sim_transfer_${internalPayoutId}` };
  }

  async lookupPayoutByInternalId(
    _connectedAccountId: string,
    internalPayoutId: string,
  ) {
    return { id: `sim_payout_${internalPayoutId}`, status: "paid" };
  }

  async retrievePayout(_connectedAccountId: string, stripePayoutId: string) {
    return { id: stripePayoutId, status: "paid" };
  }
}
