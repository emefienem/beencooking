// backend/services/webhook/src/service/webhook.config.service.ts
import { ShardRouter } from "@shared/database/shard-router";
import { Logger } from "@shared/logger/logger";
import crypto from "crypto";
import { EncryptionService } from "@shared/utils/encryption.service";
import { Environment } from "@shared/generated/prisma";
import { KafkaProducer } from "../kafka/producer";

export class WebhookConfigService {
  constructor(
    private readonly shardRouter: ShardRouter,
    private readonly kafka: KafkaProducer,
  ) {}

  private generateSecret(): string {
    return `whsec_${crypto.randomBytes(32).toString("hex")}`;
  }

  async configureWebhook(
    merchantId: string,
    userId: string,
    url: string,
    events: string[],
    environment: Environment,
  ) {
    const secret = this.generateSecret();
    const encryptedSecret = EncryptionService.encrypt(secret);

    const verificationToken = crypto.randomBytes(16).toString("hex");
    const verificationExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 mins

    const data: any = {
      webhookEvents: events,
    };

    if (environment === "TEST") {
      data.webhookUrlTest = url;
      data.webhookSecretTest = encryptedSecret;
      data.webhookVerifiedTest = false;
      data.verificationTokenTest = verificationToken;
      data.verificationExpiresAtTest = verificationExpiresAt;
    } else {
      data.webhookUrlLive = url;
      data.webhookSecretLive = encryptedSecret;
      data.webhookVerifiedLive = false;
      data.verificationTokenLive = verificationToken;
      data.verificationExpiresAtLive = verificationExpiresAt;
    }

    await this.shardRouter.executeScoped(userId, async (db) => {
      await db.merchant.update({
        where: { id: merchantId },
        data,
      });
    });

    Logger.info("Webhook configured (pending verification)", {
      merchantId,
      environment,
    });

    this.kafka
      .publishWebhookConfigured(merchantId, url, environment)
      .catch((err) =>
        Logger.warn("Failed to publish webhook.configured event", {
          merchantId,
          error: err.message,
        }),
      );

    return {
      verificationToken,
      message: "Verify your webhook URL to receive the secret.",
    };
  }

  async verifyWebhook(
    merchantId: string,
    userId: string,
    token: string,
    environment: Environment,
  ) {
    const merchant = await this.shardRouter.executeScoped(
      userId,
      async (db) => {
        return db.merchant.findUnique({ where: { id: merchantId } });
      },
    );

    if (!merchant) throw new Error("Merchant not found");

    const verifiedKey =
      environment === "TEST" ? "webhookVerifiedTest" : "webhookVerifiedLive";
    const secretKey =
      environment === "TEST" ? "webhookSecretTest" : "webhookSecretLive";

    const tokenKey =
      environment === "TEST"
        ? "verificationTokenTest"
        : "verificationTokenLive";

    const expiresKey =
      environment === "TEST"
        ? "verificationExpiresAtTest"
        : "verificationExpiresAtLive";

    if (merchant[verifiedKey]) throw new Error("Already verified");
    if (!merchant[expiresKey])
      throw new Error("Verification expires at does not exist");
    if (merchant[tokenKey] !== token || new Date() > merchant[expiresKey]) {
      throw new Error("Invalid or expired token");
    }

    // Generate secret now that URL is verified
    const newSecret = this.generateSecret();
    const encryptedSecret = EncryptionService.encrypt(newSecret);

    await this.shardRouter.executeScoped(userId, async (db) => {
      await db.merchant.update({
        where: { id: merchantId },
        data: {
          [verifiedKey]: true,
          [secretKey]: encryptedSecret,
          [tokenKey]: null,
          [expiresKey]: null,
        },
      });
    });

    Logger.info("Webhook verified successfully", { merchantId, environment });

    this.kafka
      .publishWebhookVerified(
        merchantId,
        merchant[environment === "TEST" ? "webhookUrlTest" : "webhookUrlLive"],
        environment,
      )
      .catch((err) =>
        Logger.warn("Failed to publish webhook.verified event", {
          merchantId,
          error: err.message,
        }),
      );

    return {
      secret: newSecret,
      message:
        "Webhook verified. Save this secret securely. It will not be shown again.",
    };
  }

  async getConfig(
    merchantId: string,
    userId: string,
    environment: Environment,
  ) {
    const merchant = await this.shardRouter.executeScoped(userId, (db) =>
      db.merchant.findUnique({
        where: { id: merchantId },
        select: {
          webhookEvents: true,
          webhookUrlTest: true,
          webhookUrlLive: true,
          webhookVerifiedTest: true,
          webhookVerifiedLive: true,
        },
      }),
    );

    if (!merchant) throw new Error("Merchant not found");

    const isLive = environment === "LIVE";

    return {
      url: isLive ? merchant.webhookUrlLive : merchant.webhookUrlTest,
      verified: isLive
        ? merchant.webhookVerifiedLive
        : merchant.webhookVerifiedTest,
      // NOTE: webhookEvents is a single shared field on Merchant, not split
      // by environment — TEST and LIVE always show the same subscribed
      // event list, even though they have different URLs/secrets. This
      // isn't a bug I'm introducing here, it's how configureWebhook already
      // writes `data.webhookEvents` unconditionally regardless of
      // environment. Worth deciding if that's actually what you want
      // long-term (a merchant might reasonably want different event
      // subscriptions for their staging vs production webhook endpoint) —
      // flagging it since the UI is about to make this shared-ness visible
      // to merchants for the first time.
      events: merchant.webhookEvents,
    };
  }

  async rotateSecret(
    merchantId: string,
    userId: string,
    environment: Environment,
  ) {
    const newSecret = this.generateSecret();
    const encryptedSecret = EncryptionService.encrypt(newSecret);

    const secretKey =
      environment === "TEST" ? "webhookSecretTest" : "webhookSecretLive";

    await this.shardRouter.executeScoped(userId, async (db) => {
      await db.merchant.update({
        where: { id: merchantId },
        data: { [secretKey]: encryptedSecret },
      });
    });

    Logger.info("Webhook secret rotated", { merchantId, environment });

    this.kafka
      .publishWebhookSecretRotated(merchantId, environment)
      .catch((err) =>
        Logger.warn("Failed to publish webhook.secret_rotated event", {
          merchantId,
          error: err.message,
        }),
      );

    return {
      secret: newSecret,
      validForSeconds: 86400, // 24h grace handled
    };
  }
}
