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
        userId: string | null;
        merchantId?: string | null;
        requesterEmail?: string | null;
        category: string;
        subject: string;
        createdAt: string;
    }): Promise<void>;
}
