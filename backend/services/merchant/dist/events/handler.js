"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerEventHandlers = registerEventHandlers;
// backend/services/merchant/src/events/handlers.ts
const domain_events_1 = require("@shared/domain/events/domain.events");
const apikey_service_1 = require("../../../../shared/src/domain/api-keys/apikey.service");
const logger_1 = require("@shared/logger/logger");
const merchant_service_1 = require("../service/merchant.service");
/** REGISTER ALL EVENT HANDLERS */
function registerEventHandlers() {
    // auto-generate live API key when KYC approved
    domain_events_1.DomainEvents.on("merchant.kyc.approved", async ({ merchantId, userId }) => {
        try {
            await apikey_service_1.ApiKeyService.generateLiveKey(merchantId, userId);
            await merchant_service_1.MerchantService.updateMerchantTier(userId, merchantId);
            logger_1.Logger.info("Live API key auto-generated and Merchant Tier updated on KYC approval", {
                merchantId,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to auto-generate live key", {
                merchantId,
                error: error.message,
            });
        }
    });
    // add more event handlers here
    // DomainEvents.on("merchant.suspended", async ({ merchantId }) => { ... });
}
