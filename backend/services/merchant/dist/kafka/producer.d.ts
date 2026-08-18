export interface MerchantEvent {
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
    private publishEvent;
    publishSupportTicketCreated(data: {
        ticketId: string;
        userId: string;
        merchantId?: string;
        category: string;
        subject: string;
        message: string;
        createdAt: string;
    }): Promise<void>;
}
