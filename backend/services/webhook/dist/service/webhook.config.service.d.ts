import { ShardRouter } from "@shared/database/shard-router";
import { Environment } from "@shared/generated/prisma";
import { KafkaProducer } from "../kafka/producer";
export declare class WebhookConfigService {
    private readonly shardRouter;
    private readonly kafka;
    constructor(shardRouter: ShardRouter, kafka: KafkaProducer);
    private generateSecret;
    configureWebhook(merchantId: string, userId: string, url: string, events: string[], environment: Environment): Promise<{
        verificationToken: string;
        message: string;
    }>;
    verifyWebhook(merchantId: string, userId: string, token: string, environment: Environment): Promise<{
        secret: string;
        message: string;
    }>;
    getConfig(merchantId: string, userId: string, environment: Environment): Promise<{
        url: string | null;
        verified: boolean;
        events: string[];
    }>;
    rotateSecret(merchantId: string, userId: string, environment: Environment): Promise<{
        secret: string;
        validForSeconds: number;
    }>;
}
