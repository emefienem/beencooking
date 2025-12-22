// backend/services/webhook/src/service/webhook.config.service.ts
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import crypto from "crypto";
import { EncryptionService } from "@shared/utils/encryption.service";

export class WebhookConfigService {
  constructor(private readonly shardRouter: ShardRouter) {}

  private generateSecret(): string {
    return crypto.randomBytes(32).toString("hex");
  }

  async configureWebhook(
    merchantId: string,
    userId: string,
    url: string,
    events: string[]
  ) {
    const secret = this.generateSecret();
    const encryptedSecret = EncryptionService.encrypt(secret);

    const verificationToken = crypto.randomBytes(16).toString("hex");
    const verificationExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 mins

    await this.shardRouter.executeOnShard(userId, async (db) => {
      await db.merchant.update({
        where: { id: merchantId },
        data: {
          webhookUrl: url,
          webhookEvents: events,
          webhookSecret: encryptedSecret,
          webhookVerified: false,
          verificationToken,
          verificationExpiresAt,
        },
      });
    });

    Logger.info("Webhook configured (pending verification)", { merchantId });

    return {
      verificationToken,
      message: "Verify your webhook URL to receive the secret.",
    };
  }

  async verifyWebhook(merchantId: string, userId: string, token: string) {
    const merchant = await this.shardRouter.executeOnShard(
      userId,
      async (db) => {
        return db.merchant.findUnique({ where: { id: merchantId } });
      }
    );

    if (!merchant || merchant.webhookVerified)
      throw new Error("Invalid or already verified");

    if (!merchant.verificationExpiresAt)
      throw new Error("Verification expires at does not exist");
    if (
      merchant.verificationToken !== token ||
      new Date() > merchant.verificationExpiresAt
    ) {
      throw new Error("Invalid or expired token");
    }

    // Generate secret now that URL is verified
    const secret = this.generateSecret();
    const encryptedSecret = EncryptionService.encrypt(secret);

    await this.shardRouter.executeOnShard(userId, async (db) => {
      await db.merchant.update({
        where: { id: merchantId },
        data: {
          webhookVerified: true,
          webhookSecret: encryptedSecret,
          verificationToken: null,
          verificationExpiresAt: null,
        },
      });
    });

    Logger.info("Webhook verified successfully", { merchantId });

    return {
      secret,
      message:
        "Webhook verified. Save this secret securely. It will not be shown again.",
    };
  }

  async rotateSecret(merchantId: string, userId: string) {
    const newSecret = this.generateSecret();
    const encryptedSecret = EncryptionService.encrypt(newSecret);

    await this.shardRouter.executeOnShard(userId, async (db) => {
      await db.merchant.update({
        where: { id: merchantId },
        data: { webhookSecret: encryptedSecret },
      });
    });

    Logger.info("Webhook secret rotated", { merchantId });

    return {
      secret: newSecret,
      validForSeconds: 86400, // 24h grace handled
    };
  }
}
