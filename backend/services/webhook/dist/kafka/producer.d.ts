import { Environment } from "@shared/generated/prisma";
export declare class KafkaProducer {
    private kafka;
    private producer;
    private connected;
    constructor();
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    private publish;
    publishWebhookConfigured(merchantId: string, url: string, environment: Environment): Promise<void>;
    publishWebhookVerified(merchantId: string, url: string | null, environment: Environment): Promise<void>;
    publishWebhookSecretRotated(merchantId: string, environment: Environment): Promise<void>;
}
