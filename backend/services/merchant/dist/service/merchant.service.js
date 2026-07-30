"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MerchantService = void 0;
// backend/services/merchant/src/merchant.service.ts
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const logger_1 = require("@shared/logger/logger");
const domain_events_1 = require("@shared/domain/events/domain.events");
class MerchantService {
    constructor(shardRouter, cacheService) {
        this.shardRouter = shardRouter;
        this.cacheService = cacheService;
    }
    async updateMerchant(userId, merchantId, data) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            return db.merchant.update({
                where: { id: merchantId },
                data: {
                    ...(data.businessName && { businessName: data.businessName }),
                    ...(data.businessType && { businessType: data.businessType }),
                    ...(data.webhookUrl && { webhookUrl: data.webhookUrl }),
                    ...(typeof data.autoWithdraw === "boolean" && {
                        autoWithdraw: data.autoWithdraw,
                    }),
                    ...(data.withdrawThreshold && {
                        withdrawThreshold: new library_1.Decimal(data.withdrawThreshold),
                    }),
                },
            });
        });
    }
    async updateMerchantTier(userId, merchantId) {
        await this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                include: { user: true },
            });
            if (!merchant) {
                throw new Error("Merchant not found");
            }
            /**
             * Compliance restriction always wins.
             *
             * Restricted merchants remain restricted until an administrator
             * explicitly unflags them.
             */
            if (merchant.tier === prisma_1.MerchantTier.RESTRICTED) {
                logger_1.Logger.info("Skipping automatic tier evaluation for restricted merchant", {
                    merchantId,
                });
                return;
            }
            let newTier = null;
            let reason = "";
            /**
             * NEW -> VERIFIED
             * Automatically upgrade once KYC is approved.
             */
            if (merchant.kycStatus === prisma_1.KYCStatus.APPROVED &&
                merchant.tier === prisma_1.MerchantTier.NEW) {
                newTier = prisma_1.MerchantTier.VERIFIED;
                reason = "KYC_APPROVED";
            }
            /**
             * VERIFIED -> ENTERPRISE
             * Automatically upgrade high-volume merchants.
             */
            if (merchant.liveBalance.toNumber() > 500_000 &&
                merchant.tier === prisma_1.MerchantTier.VERIFIED) {
                newTier = prisma_1.MerchantTier.ENTERPRISE;
                reason = "HIGH_VOLUME";
            }
            if (!newTier || newTier === merchant.tier) {
                return;
            }
            await db.merchant.update({
                where: { id: merchantId },
                data: {
                    tier: newTier,
                },
            });
            domain_events_1.DomainEvents.emit("merchant.updated", {
                merchantId,
            });
            logger_1.AuditLogger.audit("merchant.tier.updated", {
                actor: "system",
                actorType: "SYSTEM",
                merchantId,
                userId: merchant.userId,
                resource: "merchant",
                resourceId: merchantId,
                metadata: {
                    oldTier: merchant.tier,
                    newTier,
                    reason,
                },
            });
            logger_1.Logger.info("Merchant tier updated", {
                merchantId,
                oldTier: merchant.tier,
                newTier,
                reason,
            });
        });
    }
    async pauseWebhooks(userId, merchantId, reason) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            await db.merchant.update({
                where: { id: merchantId },
                data: {
                    webhooksPaused: true,
                    webhooksPausedAt: new Date(),
                    webhooksPausedBy: "system:kyc_revoked",
                },
            });
            const cancelled = await db.webhook.updateMany({
                where: { merchantId, status: "PENDING" },
                data: { status: "CANCELLED", errorMessage: reason },
            });
            return cancelled.count;
        });
    }
    async invalidateMerchantCache(merchantId) {
        await this.cacheService.invalidateMerchantCache(merchantId);
    }
}
exports.MerchantService = MerchantService;
