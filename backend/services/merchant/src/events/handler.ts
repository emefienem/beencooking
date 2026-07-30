// backend/services/merchant/src/events/handlers.ts
import { DomainEvents } from "@shared/domain/events/domain.events";
import { ApiKeyService } from "@shared/domain/api-keys/apikey.service";
import { Logger } from "@shared/logger/logger";
import { MerchantService } from "../service/merchant.service";

/** REGISTER ALL EVENT HANDLERS */
export function registerEventHandlers(merchantService: MerchantService) {
  // auto-generate live API key when KYC approved
  DomainEvents.on("merchant.kyc.approved", async ({ merchantId, userId }) => {
    try {
      await ApiKeyService.generateLiveKey(merchantId, userId);
      await merchantService.updateMerchantTier(userId, merchantId);
      Logger.info(
        "Live API key auto-generated and Merchant Tier updated on KYC approval",
        {
          merchantId,
        },
      );
    } catch (error: any) {
      Logger.error("Failed to auto-generate live key", {
        merchantId,
        error: error.message,
      });
    }
  });

  const revokeLiveAccess = async ({
    merchantId,
    userId,
    reason,
  }: {
    merchantId: string;
    userId: string;
    reason: string;
  }) => {
    try {
      const [keysRevoked, webhooksCancelled] = await Promise.all([
        ApiKeyService.revokeLiveKeys(merchantId, userId, reason),
        merchantService.pauseWebhooks(userId, merchantId, reason),
      ]);
      Logger.info("Live access revoked", {
        merchantId,
        reason,
        keysRevoked,
        webhooksCancelled,
      });
    } catch (error: any) {
      Logger.error("Failed to revoke live access", {
        merchantId,
        reason,
        error: error.message,
      });
    }
  };

  DomainEvents.on("merchant.kyc.revoked", revokeLiveAccess);
  DomainEvents.on("merchant.suspended", revokeLiveAccess);

  DomainEvents.on(
    "merchant.owner.deactivated",
    async ({ merchantId, userId, reason }) => {
      await ApiKeyService.revokeAllKeys(merchantId, userId, reason);

      await merchantService.pauseWebhooks(userId, merchantId, reason);
    },
  );

  DomainEvents.on(
    "merchant.updated",
    async ({ merchantId }: { merchantId: string }) => {
      try {
        await merchantService.invalidateMerchantCache(merchantId);

        Logger.info("Merchant cache invalidated", {
          merchantId,
        });
      } catch (error: any) {
        Logger.error("Failed to invalidate merchant cache", {
          merchantId,
          error: error.message,
        });
      }
    },
  );
}
