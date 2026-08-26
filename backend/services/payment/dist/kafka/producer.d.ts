import { PaymentFinalizationOutcome } from "src/types/payment.types";
export interface PaymentEvent {
    id: string;
    type: string;
    timestamp: string;
    version: string;
    source: string;
    correlation_id: string;
    data: Record<string, any>;
}
export declare class KafkaProducer {
    private kafka;
    private producer;
    private connected;
    constructor();
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    publishEvent(topic: string, event: PaymentEvent): Promise<void>;
    publishPaymentIntentCreated(paymentIntentId: string, merchantId: string, amount: number, currency: string, country?: string, additionalData?: {
        riskScore?: number;
        riskLevel?: string;
        merchantCustomerRef?: string;
        environment?: string;
    }): Promise<void>;
    publishPaymentSucceeded(transactionId: string, paymentIntentId: string, merchantId: string, additionalData?: {
        amount?: number;
        netAmount?: number;
        currency?: string;
        paymentMethod?: string;
        merchantCustomerRef: string | null;
        environment?: string;
        processedAt?: Date;
    }): Promise<void>;
    publishPaymentFailed(paymentIntentId: string, merchantId: string, reason: string, additionalData?: {
        transactionId?: string;
        amount?: number;
        currency?: string;
        failureCode?: string;
        environment?: string;
    }): Promise<void>;
    publishPaymentCancelled(paymentIntentId: string, merchantId: string, additionalData?: {
        amount?: number;
        currency?: string;
        environment?: string;
    }): Promise<void>;
    publishRefundCreated(refundId: string, transactionId: string, merchantId: string, amount: number, currency: string, reason: string, environment: string): Promise<void>;
    publishDisputeCreated(disputeId: string, transactionId: string, merchantId: string, amount: number, currency: string, reason: string, environment: string): Promise<void>;
    publishDisputeResolved(disputeId: string, transactionId: string, merchantId: string, outcome: string, environment: string): Promise<void>;
    publishDisputeResponseSubmitted(disputeId: string, transactionId: string, merchantId: string, response: string, evidenceIds: string[], environment: string): Promise<void>;
    publishPaymentIntentFinalized(paymentIntentId: string, subscriptionId: string, merchantId: string, merchantUserId: string, outcome: PaymentFinalizationOutcome): Promise<void>;
    publishPayoutSucceeded(payoutId: string, merchantId: string, amount: number, currency: string, environment: string): Promise<void>;
    publishPayoutFailed(payoutId: string, merchantId: string, amount: number, currency: string, environment: string): Promise<void>;
}
