"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MerchantService = void 0;
// backend/services/merchant/src/merchant.service.ts
const prisma_1 = require("@shared/generated/prisma");
const library_1 = require("@shared/generated/prisma/runtime/library");
const shard_router_1 = require("@shared/database/shard-router");
const logger_1 = require("@shared/logger/logger");
class MerchantService {
    static async updateMerchant(userId, merchantId, data) {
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
    static async updateMerchantTier(userId, merchantId) {
        await this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                include: { user: true },
            });
            if (!merchant) {
                throw new Error("Merchant not found");
            }
            let newTier = null;
            let reason = "";
            // auto-upgrade based on KYC
            if (merchant.kycStatus === "APPROVED" &&
                merchant.tier === prisma_1.MerchantTier.NEW) {
                newTier = prisma_1.MerchantTier.VERIFIED;
                reason = "KYC_APPROVED";
            }
            // upgrade to enterprise based on balance
            if (merchant.liveBalance.toNumber() > 500_000 &&
                merchant.tier === prisma_1.MerchantTier.VERIFIED) {
                newTier = prisma_1.MerchantTier.ENTERPRISE;
                reason = "HIGH_VOLUME";
            }
            // downgrade recovery from restriction
            if (merchant.tier === prisma_1.MerchantTier.RESTRICTED) {
                const disputedTx = await db.transaction.findFirst({
                    where: {
                        merchantId,
                        status: prisma_1.TransactionStatus.DISPUTED,
                        createdAt: {
                            gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                        },
                    },
                });
                if (!disputedTx) {
                    newTier = prisma_1.MerchantTier.NEW;
                    reason = "RESTRICTION_LIFTED";
                }
            }
            if (!newTier || newTier === merchant.tier)
                return;
            // update merchant tier
            await db.merchant.update({
                where: { id: merchantId },
                data: { tier: newTier },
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
}
exports.MerchantService = MerchantService;
MerchantService.shardRouter = new shard_router_1.ShardRouter();
