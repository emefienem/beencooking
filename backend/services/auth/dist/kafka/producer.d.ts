export interface AuthEvent {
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
    publishEvent(topic: string, event: AuthEvent): Promise<void>;
    publishUserSignUp(data: {
        userId: string;
        email: string;
    }): Promise<void>;
    publishSuspiciousLogin(data: {
        userId: string;
        email: string;
        timestamp: string;
        ipAddress?: string;
        location?: string;
        device?: string;
        reason?: string;
    }): Promise<void>;
    publishPasswordResetRequested(data: {
        userId: string;
        email: string;
        resetToken: string;
        expiresInMinutes: number;
    }): Promise<void>;
    publishPasswordChanged(data: {
        userId: string;
        email: string;
        timestamp: string;
    }): Promise<void>;
    publishTwoFactorToggled(data: {
        userId: string;
        email: string;
        enabled: boolean;
        timestamp: string;
    }): Promise<void>;
}
