// backend/services/payment/src/rails/sepa/sepa.rail.ts
import { PaymentMethod } from "@shared/generated/prisma";
import {
  IPaymentRail,
  AuthorizationRequest,
  AuthorizationResponse,
  CaptureResponse,
  VoidResponse,
  RefundResponse,
  PaymentStatus,
  RailHealthStatus,
  WebhookProcessResult,
} from "../base/payment.base.interface";
import { Logger } from "@shared/logger/logger";
import crypto from "crypto";
import { RiskScoringService } from "../../risk/risk.service";

/** --------------------- SEPA RAIL --------------------- */
export interface SEPARailConfig {
  baseUrl: string;
  apiKey: string;
  webhookSecret: string;
}

export class SEPARail implements IPaymentRail {
  readonly name = "SEPA Bank Transfer";
  readonly supportedMethods: PaymentMethod[] = ["BANK_TRANSFER"];
  readonly supportedCurrencies = ["EUR"];
  readonly supportedCountries = [
    "AT", //austria
    "BE", // belgium
    "CY", // cyprus
    "EE", // estonia
    "FI", // finland
    "FR", // france
    "DE", // germany
    "GR", // greece
    "IE", // ireland
    "IT", // italy
    "LV", // latvia
    "LT", // lithuania
    "LU", // luxembourg
    "MT", // malta
    "NL", // netherland
    "PT", // portugal
    "SK", // slovakia
    "SI", // slovenia
    "ES", // spain
  ];

  private baseUrl: string;
  private apiKey: string;
  private webhookSecret: string;

  constructor(config: SEPARailConfig) {
    this.baseUrl = config.baseUrl;
    this.apiKey = config.apiKey;
    this.webhookSecret = config.webhookSecret;
  }

  async initialize(): Promise<void> {
    Logger.info("Initializing SEPA Rail");
    const health = await this.healthCheck();
    if (!health.healthy) throw new Error("SEPA provider health check failed");
    Logger.info("SEPA Rail initialized");
  }

  async healthCheck(): Promise<RailHealthStatus> {
    const start = Date.now();
    try {
      const response = await this.makeRequest("/health", "GET");
      return {
        healthy: response.status === "operational",
        latency: Date.now() - start,
        lastCheck: new Date(),
      };
    } catch (error: any) {
      return {
        healthy: false,
        latency: Date.now() - start,
        lastCheck: new Date(),
        details: { error: error.message },
      };
    }
  }

  async authorizePayment(
    request: AuthorizationRequest
  ): Promise<AuthorizationResponse> {
    if (!request.bank)
      throw new Error("Bank details required for SEPA payment");
    const actor = request.paymentActor;

    Logger.info("Initiating SEPA transfer", {
      actorId: actor.actorId,
      amount: request.amount,
      iban: request.bank.iban?.substring(0, 4) + "****",
    });

    try {
      // const risk = await RiskScoringService.calculateRiskScore(
      //   {
      //     paymentIntentId: request.paymentIntentId,
      //     paymentActorId: actor.actorId,
      //     amount: request.amount,
      //     currency: request.currency,
      //     ipAddress: actor.ipAddress,
      //     deviceFingerprint: actor.deviceFingerprint,
      //     country: actor.country,
      //   },
      //   request.merchantId
      // );
      // if (risk.recommendation === "decline") {
      //   return {
      //     success: false,
      //     authorizationId: crypto.randomUUID(),
      //     externalId: "",
      //     status: "declined",
      //     amount: request.amount,
      //     currency: request.currency,
      //     declineCode: "high_risk",
      //     declineReason: risk.rulesTriggered.join(", "),
      //   };
      // }
      let urgency: "INSTANT" | "STANDARD" = "INSTANT";

      // if (risk.recommendation === "review") {
      //   urgency = "STANDARD"; // not INSTANT
      // }

      const response = await this.makeRequest("/transfers", "POST", {
        amount: {
          value: Math.round(request.amount * 100),
          currency: request.currency,
        },
        creditor: {
          name: request.bank.accountHolderName,
          iban: request.bank.iban,
          bic: request.bank.bic,
        },
        debtor: {
          iban: process.env.PLATFORM_IBAN,
          name: process.env.PLATFORM_NAME,
        },
        reference: `PAY-${crypto.randomUUID().substring(0, 8)}`,
        urgency,
        metadata: { actorId: actor.actorId, ...request.metadata },
      });

      return {
        success: true,
        authorizationId: response.transferId,
        externalId: response.endToEndId,
        status: "processing",
        amount: request.amount,
        currency: request.currency,
        metadata: {
          estimatedSettlement:
            response.urgency === "INSTANT" ? "10 seconds" : "1-2 business days",
          reference: response.reference,
        },
      };
    } catch (error: any) {
      Logger.error("SEPA transfer failed", {
        actorId: actor.actorId,
        error: error.message,
      });
      return {
        success: false,
        authorizationId: crypto.randomUUID(),
        externalId: "",
        status: "declined",
        amount: request.amount,
        currency: request.currency,
        declineReason: error.message,
      };
    }
  }

  async capturePayment(
    authId: string,
    amount?: number
  ): Promise<CaptureResponse> {
    try {
      const transfer = await this.makeRequest(`/transfers/${authId}`, "GET");
      if (transfer.status !== "SETTLED")
        throw new Error(`Transfer not settled: ${transfer.status}`);
      const value = transfer.amount.value / 100;
      return {
        success: true,
        captureId: authId,
        externalId: transfer.endToEndId,
        amount: value,
        currency: transfer.amount.currency,
        fee: this.calculateSEPAFee(value),
        netAmount: value - this.calculateSEPAFee(value),
      };
    } catch (error: any) {
      Logger.error("SEPA capture failed", { error: error.message, authId });
      throw error;
    }
  }

  async voidPayment(authId: string): Promise<VoidResponse> {
    try {
      await this.makeRequest(`/transfers/${authId}/recall`, "POST", {
        reason: "CUSTOMER_REQUEST",
      });
      return { success: true, voidId: authId, externalId: authId };
    } catch (error: any) {
      Logger.error("SEPA recall failed", { error: error.message });
      throw new Error("Cannot recall SEPA transfer - may have already settled");
    }
  }

  async refundPayment(
    transactionId: string,
    amount?: number
  ): Promise<RefundResponse> {
    try {
      const originalTransfer = await this.makeRequest(
        `/transfers/${transactionId}`,
        "GET"
      );
      const response = await this.makeRequest("/transfers", "POST", {
        amount: amount
          ? { value: Math.round(amount * 100), currency: "EUR" }
          : originalTransfer.amount,
        creditor: {
          iban: originalTransfer.debtor.iban,
          name: originalTransfer.debtor.name,
        },
        debtor: {
          iban: originalTransfer.creditor.iban,
          name: originalTransfer.creditor.name,
        },
        reference: `REFUND-${transactionId}`,
        urgency: "INSTANT",
      });
      return {
        success: true,
        refundId: response.transferId,
        externalId: response.endToEndId,
        amount: response.amount.value / 100,
        currency: response.amount.currency,
        status: "pending",
      };
    } catch (error: any) {
      Logger.error("SEPA refund failed", { error: error.message });
      throw error;
    }
  }

  async getPaymentStatus(externalId: string): Promise<PaymentStatus> {
    const response = await this.makeRequest(`/transfers/${externalId}`, "GET");
    return {
      externalId,
      status: this.mapStatus(response.status),
      amount: response.amount.value / 100,
      currency: response.amount.currency,
      events: response.events || [],
    };
  }

  validateWebhook(payload: any, signature: string): boolean {
    const computed = crypto
      .createHmac("sha256", this.webhookSecret)
      .update(JSON.stringify(payload))
      .digest("hex");
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(computed)
    );
  }

  async processWebhook(payload: any): Promise<WebhookProcessResult> {
    Logger.info("Processing SEPA webhook", {
      eventType: payload.eventType,
      transferId: payload.transferId,
    });
    let action: "capture" | "void" | "refund" | "update_status" | undefined;
    switch (payload.eventType) {
      case "transfer.settled":
        action = "capture";
        break;
      case "transfer.failed":
      case "transfer.returned":
        action = "void";
        break;
      default:
        action = "update_status";
    }
    return {
      eventType: payload.eventType,
      externalId: payload.transferId,
      processed: !!action,
      action,
      data: payload,
    };
  }

  private mapStatus(status: string): PaymentStatus["status"] {
    switch (status) {
      case "SETTLED":
        return "captured";
      case "PENDING":
      case "PROCESSING":
        return "authorized";
      case "FAILED":
      case "RETURNED":
        return "failed";
      default:
        return "authorized";
    }
  }

  private calculateSEPAFee(amount: number): number {
    return 0.2;
  }

  private async makeRequest(
    endpoint: string,
    method: "GET" | "POST",
    body?: any
  ): Promise<any> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      ...(body && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `HTTP ${response.status}`);
    }
    return response.json();
  }
}
