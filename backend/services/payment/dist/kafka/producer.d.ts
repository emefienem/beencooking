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
    publishPaymentIntentCreated(paymentIntentId: string, merchantId: string, amount: number, currency: string, country?: string): Promise<void>;
    publishPaymentSucceeded(transactionId: string, paymentIntentId: string, merchantId: string): Promise<void>;
    publishPaymentFailed(paymentIntentId: string, merchantId: string, reason: string): Promise<void>;
}
