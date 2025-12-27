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
    return this.shardRouter.executeScoped(userId, async (db) => {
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
    limitedLive = false
  ) {
    // PHASE 1: global lookup
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { id: true, userId: true },
      });

      if (!merchant) return null;

      return merchant;
    });

    if (!result) {
      throw new Error("Merchant not found");
    }

    // PHASE 2: scoped mutation
    return this.shardRouter.executeScoped(result.userId, async (db) => {
      const merchant = await db.merchant.update({
        where: { id: merchantId },
        data: {
          kycStatus: "APPROVED",
          isVerified: true,
          limitedLive,
          verifiedAt: new Date(),
        },
      });

      // Emit domain event AFTER DB success
      await DomainEvents.emit("merchant.kyc.approved", {
        merchantId: merchant.id,
        userId: merchant.userId,
        limitedLive,
      });

      AuditLogger.audit("kyc.approved", {
        adminId,
        merchantId,
        limitedLive,
      });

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
    // PHASE 1: global lookup
    const result = await this.shardRouter.executeGlobal(async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: { id: true, userId: true },
      });

      if (!merchant) return null;

      return merchant;
    });

    if (!result) {
      throw new Error("Merchant not found");
    }

    // PHASE 2: scoped mutation
    return this.shardRouter.executeScoped(result.userId, async (db) => {
      await db.merchant.update({
        where: { id: merchantId },
        data: { kycStatus: "REJECTED" },
      });

      AuditLogger.audit("kyc.rejected", {
        adminId,
        merchantId,
        reason,
      });

      return {
        success: true,
        message: "KYC rejected",
      };
    });
  }

  // ==================== GET KYC STATUS ====================
  static async getKYCStatus(userId: string, merchantId: string) {
    return this.shardRouter.executeScoped(userId, async (db) => {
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
    return this.shardRouter.executeScoped(userId, async (db) => {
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
