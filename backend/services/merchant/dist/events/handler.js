"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerEventHandlers = registerEventHandlers;
// backend/services/merchant/src/events/handlers.ts
const domain_events_1 = require("@shared/domain/events/domain.events");
const apikey_service_1 = require("@shared/domain/api-keys/apikey.service");
const logger_1 = require("@shared/logger/logger");
/** REGISTER ALL EVENT HANDLERS */
function registerEventHandlers(merchantService) {
    // auto-generate live API key when KYC approved
    domain_events_1.DomainEvents.on("merchant.kyc.approved", async ({ merchantId, userId }) => {
        try {
            await apikey_service_1.ApiKeyService.generateLiveKey(merchantId, userId);
            await merchantService.updateMerchantTier(userId, merchantId);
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
    const revokeLiveAccess = async ({ merchantId, userId, reason, }) => {
        try {
            const [keysRevoked, webhooksCancelled] = await Promise.all([
                apikey_service_1.ApiKeyService.revokeLiveKeys(merchantId, userId, reason),
                merchantService.pauseWebhooks(userId, merchantId, reason),
            ]);
            logger_1.Logger.info("Live access revoked", {
                merchantId,
                reason,
                keysRevoked,
                webhooksCancelled,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to revoke live access", {
                merchantId,
                reason,
                error: error.message,
            });
        }
    };
    domain_events_1.DomainEvents.on("merchant.kyc.revoked", revokeLiveAccess);
    domain_events_1.DomainEvents.on("merchant.suspended", revokeLiveAccess);
    domain_events_1.DomainEvents.on("merchant.owner.deactivated", async ({ merchantId, userId, reason }) => {
        await apikey_service_1.ApiKeyService.revokeAllKeys(merchantId, userId, reason);
        await merchantService.pauseWebhooks(userId, merchantId, reason);
    });
    domain_events_1.DomainEvents.on("merchant.updated", async ({ merchantId }) => {
        try {
            await merchantService.invalidateMerchantCache(merchantId);
            logger_1.Logger.info("Merchant cache invalidated", {
                merchantId,
            });
        }
        catch (error) {
            logger_1.Logger.error("Failed to invalidate merchant cache", {
                merchantId,
                error: error.message,
            });
        }
    });
}
