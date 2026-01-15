import { AuthEvent } from "../../src/types/auth.types";
export declare class KafkaProducer {
    private kafka;
    private producer;
    private connected;
    constructor();
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    publishEvent(topic: string, event: AuthEvent): Promise<void>;
    publishUserRegistered(userId: string, email: string, role: string, correlationId: string): Promise<void>;
    publishUserLoggedIn(userId: string, email: string, ipAddress: string, deviceId: string, correlationId: string): Promise<void>;
    publish2FAEnabled(userId: string, correlationId: string): Promise<void>;
}
