import { PaymentMethod } from "@shared/generated/prisma";
import {
  AuthorizationRequest,
  AuthorizationResponse,
  CaptureResponse,
  IPaymentRail,
  RailHealthStatus,
  RefundResponse,
  VoidResponse,
} from "../base/payment.base.interface";

export class PaymentManager {
  private rails: Map<PaymentMethod, IPaymentRail> = new Map();

  registerRail(method: PaymentMethod, rail: IPaymentRail): void {
    this.rails.set(method, rail);
  }

  async initialize(): Promise<void> {
    const initPromises = Array.from(this.rails.values()).map((rail) =>
      rail.initialize()
    );
    await Promise.all(initPromises);
  }

  async healthCheck(): Promise<Map<PaymentMethod, RailHealthStatus>> {
    const statuses = new Map<PaymentMethod, RailHealthStatus>();

    for (const [method, rail] of this.rails.entries()) {
      try {
        const status = await rail.healthCheck();
        statuses.set(method, status);
      } catch (error: any) {
        statuses.set(method, {
          healthy: false,
          lastCheck: new Date(),
          details: { error: error.message },
        });
      }
    }

    return statuses;
  }

  getRail(method: PaymentMethod): IPaymentRail {
    const rail = this.rails.get(method);

    if (!rail)
      throw new Error(`Payment rail not configured for method: ${method}`);
    return rail;
  }

  async authorizePayment(
    method: PaymentMethod,
    request: AuthorizationRequest
  ): Promise<AuthorizationResponse> {
    const rail = this.getRail(method);
    return rail.authorizePayment(request);
  }

  async capturePayment(
    method: PaymentMethod,
    authId: string,
    amount?: number
  ): Promise<CaptureResponse> {
    const rail = this.getRail(method);
    return rail.capturePayment(authId, amount);
  }

  async voidPayment(
    method: PaymentMethod,
    authId: string
  ): Promise<VoidResponse> {
    const rail = this.getRail(method);
    return rail.voidPayment(authId);
  }

  async refundPayment(
    method: PaymentMethod,
    transactionId: string,
    amount?: number
  ): Promise<RefundResponse> {
    const rail = this.getRail(method);
    return rail.refundPayment(transactionId, amount);
  }
}
