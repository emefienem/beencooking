import { ShardRouter } from "@shared/database/shard-router";
import { Environment } from "@shared/generated/prisma";
export declare class WebhookConfigService {
    private readonly shardRouter;
    constructor(shardRouter: ShardRouter);
    private generateSecret;
    configureWebhook(merchantId: string, userId: string, url: string, events: string[], environment: Environment): Promise<{
        verificationToken: string;
        message: string;
    }>;
    verifyWebhook(merchantId: string, userId: string, token: string, environment: Environment): Promise<{
        secret: string;
        message: string;
    }>;
    rotateSecret(merchantId: string, userId: string, environment: Environment): Promise<{
        secret: string;
        validForSeconds: number;
    }>;
}
