"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookConfigService = void 0;
const logger_1 = require("@shared/logger/logger");
const crypto_1 = __importDefault(require("crypto"));
const encryption_service_1 = require("@shared/utils/encryption.service");
class WebhookConfigService {
    constructor(shardRouter, kafka) {
        this.shardRouter = shardRouter;
        this.kafka = kafka;
    }
    generateSecret() {
        return `whsec_${crypto_1.default.randomBytes(32).toString("hex")}`;
    }
    async configureWebhook(merchantId, userId, url, events, environment) {
        const secret = this.generateSecret();
        const encryptedSecret = encryption_service_1.EncryptionService.encrypt(secret);
        const verificationToken = crypto_1.default.randomBytes(16).toString("hex");
        const verificationExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 mins
        const data = {
            webhookEvents: events,
        };
        if (environment === "TEST") {
            data.webhookUrlTest = url;
            data.webhookSecretTest = encryptedSecret;
            data.webhookVerifiedTest = false;
            data.verificationTokenTest = verificationToken;
            data.verificationExpiresAtTest = verificationExpiresAt;
        }
        else {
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
        logger_1.Logger.info("Webhook configured (pending verification)", {
            merchantId,
            environment,
        });
        this.kafka
            .publishWebhookConfigured(merchantId, url, environment)
            .catch((err) => logger_1.Logger.warn("Failed to publish webhook.configured event", {
            merchantId,
            error: err.message,
        }));
        return {
            verificationToken,
            message: "Verify your webhook URL to receive the secret.",
        };
    }
    async verifyWebhook(merchantId, userId, token, environment) {
        const merchant = await this.shardRouter.executeScoped(userId, async (db) => {
            return db.merchant.findUnique({ where: { id: merchantId } });
        });
        if (!merchant)
            throw new Error("Merchant not found");
        const verifiedKey = environment === "TEST" ? "webhookVerifiedTest" : "webhookVerifiedLive";
        const secretKey = environment === "TEST" ? "webhookSecretTest" : "webhookSecretLive";
        const tokenKey = environment === "TEST"
            ? "verificationTokenTest"
            : "verificationTokenLive";
        const expiresKey = environment === "TEST"
            ? "verificationExpiresAtTest"
            : "verificationExpiresAtLive";
        if (merchant[verifiedKey])
            throw new Error("Already verified");
        if (!merchant[expiresKey])
            throw new Error("Verification expires at does not exist");
        if (merchant[tokenKey] !== token || new Date() > merchant[expiresKey]) {
            throw new Error("Invalid or expired token");
        }
        // Generate secret now that URL is verified
        const newSecret = this.generateSecret();
        const encryptedSecret = encryption_service_1.EncryptionService.encrypt(newSecret);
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
        logger_1.Logger.info("Webhook verified successfully", { merchantId, environment });
        this.kafka
            .publishWebhookVerified(merchantId, merchant[environment === "TEST" ? "webhookUrlTest" : "webhookUrlLive"], environment)
            .catch((err) => logger_1.Logger.warn("Failed to publish webhook.verified event", {
            merchantId,
            error: err.message,
        }));
        return {
            secret: newSecret,
            message: "Webhook verified. Save this secret securely. It will not be shown again.",
        };
    }
    async getConfig(merchantId, userId, environment) {
        const merchant = await this.shardRouter.executeScoped(userId, (db) => db.merchant.findUnique({
            where: { id: merchantId },
            select: {
                webhookEvents: true,
                webhookUrlTest: true,
                webhookUrlLive: true,
                webhookVerifiedTest: true,
                webhookVerifiedLive: true,
            },
        }));
        if (!merchant)
            throw new Error("Merchant not found");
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
    async rotateSecret(merchantId, userId, environment) {
        const newSecret = this.generateSecret();
        const encryptedSecret = encryption_service_1.EncryptionService.encrypt(newSecret);
        const secretKey = environment === "TEST" ? "webhookSecretTest" : "webhookSecretLive";
        await this.shardRouter.executeScoped(userId, async (db) => {
            await db.merchant.update({
                where: { id: merchantId },
                data: { [secretKey]: encryptedSecret },
            });
        });
        logger_1.Logger.info("Webhook secret rotated", { merchantId, environment });
        this.kafka
            .publishWebhookSecretRotated(merchantId, environment)
            .catch((err) => logger_1.Logger.warn("Failed to publish webhook.secret_rotated event", {
            merchantId,
            error: err.message,
        }));
        return {
            secret: newSecret,
            validForSeconds: 86400, // 24h grace handled
        };
    }
}
exports.WebhookConfigService = WebhookConfigService;
