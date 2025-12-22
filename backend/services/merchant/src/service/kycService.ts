// backend/services/merchant/src/service/kyc.service.ts

import { ShardRouter } from "@shared/database/shard-router";
import { AuditLogger } from "@shared/logger/logger";
import { DomainEvents } from "@shared/domain/events/domain.events";
import { KYCStatus } from "@shared/generated/prisma";
// import { KYCStatus } from "@shared/domain/environment/kyc-status";

export class KYCService {
  private static shardRouter = new ShardRouter();

  // ==================== SUBMIT KYC ====================
  static async submit(userId: string, merchantId: string, data: any) {
    return this.shardRouter.executeOnShard(userId, async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
      });

      if (!merchant) throw new Error("Merchant not found");

      if (merchant.kycStatus !== KYCStatus.NOT_STARTED) {
        throw new Error(`KYC already ${merchant.kycStatus}`);
      }

      await db.kYCSubmission.create({
        data: {
          merchantId,
          ...data,
          status: "PENDING",
          submittedAt: new Date(),
        },
      });

      await db.merchant.update({
        where: { id: merchantId },
        data: { kycStatus: "PENDING" },
      });

      AuditLogger.audit("kyc.submitted", { userId, merchantId });

      return {
        success: true,
        message: "KYC submitted for review",
      };
    });
  }

  // ==================== APPROVE KYC ====================
  static async approve(
    adminId: string,
    merchantId: string,
    limitedLive = false // this should be optional: start in LIMITED mode
  ) {
    // find merchant's userId
    let merchantUserId: string | null = null;

    for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
      const db = this.shardRouter.shards.get(i);
      if (!db) continue;

      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      });

      if (merchant) {
        merchantUserId = merchant.userId;
        break;
      }
    }

    if (!merchantUserId) throw new Error("Merchant not found");

    return this.shardRouter.executeOnShard(merchantUserId, async (db) => {
      const merchant = await db.merchant.update({
        where: { id: merchantId },
        data: {
          kycStatus: "APPROVED",
          isVerified: true,
          limitedLive, // set LIMITED mode if requested
          verifiedAt: new Date(),
        },
      });

      // EMIT DOMAIN EVENT - Auto-generates live key
      await DomainEvents.emit("merchant.kyc.approved", {
        merchantId: merchant.id,
        userId: merchant.userId,
        limitedLive,
      });

      AuditLogger.audit("kyc.approved", { adminId, merchantId, limitedLive });

      return {
        success: true,
        message: limitedLive
          ? "KYC approved. Merchant in LIMITED live mode."
          : "KYC approved. Merchant in LIVE mode.",
        mode: limitedLive ? "LIMITED" : "LIVE",
      };
    });
  }

  // ==================== REJECT KYC ====================
  static async reject(adminId: string, merchantId: string, reason: string) {
    let merchantUserId: string | null = null;

    for (let i = 0; i < this.shardRouter.SHARD_COUNT; i++) {
      const db = this.shardRouter.shards.get(i);
      if (!db) continue;

      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { userId: true },
      });

      if (merchant) {
        merchantUserId = merchant.userId;
        break;
      }
    }

    if (!merchantUserId) throw new Error("Merchant not found");

    return this.shardRouter.executeOnShard(merchantUserId, async (db) => {
      await db.merchant.update({
        where: { id: merchantId },
        data: { kycStatus: "REJECTED" },
      });

      AuditLogger.audit("kyc.rejected", { adminId, merchantId, reason });

      return {
        success: true,
        message: "KYC rejected",
      };
    });
  }

  // ==================== GET KYC STATUS ====================
  static async getKYCStatus(userId: string, merchantId: string) {
    return this.shardRouter.executeOnShard(userId, async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: {
          kycStatus: true,
          isVerified: true,
          verifiedAt: true,
        },
      });

      if (!merchant) {
        throw new Error("Merchant not found");
      }

      const kycSubmission = await db.kYCSubmission.findFirst({
        where: { merchantId },
        orderBy: { submittedAt: "desc" },
      });

      return {
        kycStatus: merchant.kycStatus,
        isVerified: merchant.isVerified,
        verifiedAt: merchant.verifiedAt,
        environment: merchant.isVerified ? "LIVE" : "TEST",
        submission: kycSubmission
          ? {
              id: kycSubmission.id,
              status: kycSubmission.status,
              submittedAt: kycSubmission.submittedAt,
              reviewedAt: kycSubmission.reviewedAt,
              reviewNotes: kycSubmission.reviewNotes,
            }
          : null,
      };
    });
  }

  // ==================== RESUBMIT KYC (After Rejection) ====================
  static async resubmitKYC(userId: string, merchantId: string, kycData: any) {
    return this.shardRouter.executeOnShard(userId, async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
      });

      if (!merchant) {
        throw new Error("Merchant not found");
      }

      if (merchant.kycStatus !== "REJECTED") {
        throw new Error("Can only resubmit rejected KYC applications");
      }

      // Update merchant status back to NOT_STARTED to allow resubmission
      await db.merchant.update({
        where: { id: merchantId },
        data: { kycStatus: "NOT_STARTED" },
      });

      // Submit new KYC
      return this.submit(userId, merchantId, kycData);
    });
  }
}

export default KYCService;
