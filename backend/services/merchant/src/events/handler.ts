// backend/services/merchant/src/events/handlers.ts
import { DomainEvents } from "@shared/domain/events/domain.events";
import { ApiKeyService } from "../../../../shared/src/domain/api-keys/apikey.service";
import { Logger } from "@shared/logger/logger";
import { MerchantService } from "../service/merchant.service";

/** REGISTER ALL EVENT HANDLERS */
export function registerEventHandlers() {
  // auto-generate live API key when KYC approved
  DomainEvents.on("merchant.kyc.approved", async ({ merchantId, userId }) => {
    try {
      await ApiKeyService.generateLiveKey(merchantId, userId);
      await MerchantService.updateMerchantTier(userId, merchantId);
      Logger.info(
        "Live API key auto-generated and Merchant Tier updated on KYC approval",
        {
          merchantId,
        }
      );
    } catch (error: any) {
      Logger.error("Failed to auto-generate live key", {
        merchantId,
        error: error.message,
      });
    }
  });

  // add more event handlers here
  // DomainEvents.on("merchant.suspended", async ({ merchantId }) => { ... });
}
