// backend/services/merchant/src/merchant.service.ts
import { MerchantTier } from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";

export class MerchantService {
  private static shardRouter = new ShardRouter();

  static async updateMerchant(userId: string, merchantId: string, data: any) {
    return this.shardRouter.executeOnShard(userId, async (db) => {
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
            withdrawThreshold: new Decimal(data.withdrawThreshold),
          }),
        },
      });
    });
  }

  static async updateMerchantTier(
    userId: string,
    merchantId: string
  ): Promise<void> {
    await this.shardRouter.executeOnShard(userId, async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        include: { user: true },
      });

      if (!merchant) {
        throw new Error("Merchant not found");
      }

      let newTier: MerchantTier | null = null;
      let reason = "";

      // auto-upgrade based on KYC
      if (merchant.kycStatus === "APPROVED" && merchant.tier === "NEW") {
        newTier = "VERIFIED";
        reason = "KYC_APPROVED";
      }

      // upgrade to enterprise based on balance
      if (
        merchant.balance.toNumber() > 500_000 &&
        merchant.tier === "VERIFIED"
      ) {
        newTier = "ENTERPRISE";
        reason = "HIGH_VOLUME";
      }

      // downgrade recovery from restriction
      if (merchant.tier === "RESTRICTED") {
        const disputedTx = await db.transaction.findFirst({
          where: {
            merchantId,
            status: "DISPUTED",
            createdAt: {
              gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
            },
          },
        });

        if (!disputedTx) {
          newTier = "NEW";
          reason = "RESTRICTION_LIFTED";
        }
      }

      if (!newTier || newTier === merchant.tier) return;

      await db.$transaction([
        db.merchant.update({
          where: { id: merchantId },
          data: { tier: newTier },
        }),
        db.auditLog.create({
          data: {
            userId: merchant.userId,
            action: "merchant.tier.updated",
            resource: "merchant",
            resourceId: merchantId,
            metadata: {
              oldTier: merchant.tier,
              newTier,
              reason,
            },
          },
        }),
      ]);

      console.log(
        `✅ Merchant ${merchantId} tier updated: ${merchant.tier} → ${newTier}`
      );
    });
  }

  /** ADMIN */
  static async restrictMerchantTier(
    userId: string,
    merchantId: string,
    reason: string,
    adminUserId?: string
  ): Promise<void> {
    await this.shardRouter.executeOnShard(userId, async (db) => {
      await db.$transaction([
        db.merchant.update({
          where: { id: merchantId },
          data: { tier: "RESTRICTED" },
        }),
        db.auditLog.create({
          data: {
            userId: adminUserId,
            action: "merchant.tier.restricted",
            resource: "merchant",
            resourceId: merchantId,
            metadata: { reason },
          },
        }),
      ]);
    });
  }
}
