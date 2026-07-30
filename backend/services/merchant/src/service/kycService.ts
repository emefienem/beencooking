// backend/services/merchant/src/service/kyc.service.ts

import { ShardRouter } from "@shared/database/shard-router";
import { AuditLogger } from "@shared/logger/logger";
import { KYCStatus } from "@shared/generated/prisma";
import { NormalizedKYCSubmission } from "../dto/kyc.dto";
import { DocumentService } from "./document.service";
// import { KYCStatus } from "@shared/domain/environment/kyc-status";

export class KYCService {
  constructor(private shardRouter: ShardRouter) {}

  private async findUnownedUrls(
    userId: string,
    merchantId: string,
    urls: string[],
  ): Promise<string[]> {
    return this.shardRouter.executeScoped(userId, async (db) => {
      const owned = await db.merchantDocument.findMany({
        where: { merchantId, url: { in: urls } },
        select: { url: true },
      });
      const ownedSet = new Set(owned.map((d) => d.url));
      return urls.filter((u) => !ownedSet.has(u));
    });
  }

  private extractDocumentUrls(normalized: NormalizedKYCSubmission): string[] {
    const docs = JSON.parse(normalized.documents);
    return [
      docs.identityDocument,
      docs.proofOfAddress,
      docs.businessRegistrationCertificate,
    ];
  }
  // ==================== SUBMIT KYC ====================
  async submit(
    userId: string,
    merchantId: string,
    data: NormalizedKYCSubmission,
  ) {
    // ownership check happens before we touch the transaction —
    // no reason to hold a scoped connection open for an auth check
    const urls = this.extractDocumentUrls(data);
    const unowned = await this.findUnownedUrls(userId, merchantId, urls);
    if (unowned.length > 0) {
      throw new Error(
        `One or more documents are not associated with your account: ${unowned.join(", ")}`,
      );
    }
    return this.shardRouter.executeScoped(userId, async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
      });
      if (!merchant) throw new Error("Merchant not found");

      if (merchant.kycStatus !== KYCStatus.NOT_STARTED) {
        throw new Error(`KYC already ${merchant.kycStatus}`);
      }

      try {
        await db.kYCSubmission.create({
          data: {
            merchantId,
            ...data,
            status: "PENDING",
            submittedAt: new Date(),
          },
        });
      } catch (err: any) {
        // P2002 = unique constraint violation → the partial index caught a race
        if (err.code === "P2002") {
          throw new Error("A KYC submission is already pending review");
        }
        throw err;
      }

      await db.merchant.update({
        where: { id: merchantId },
        data: { kycStatus: "PENDING" },
      });

      AuditLogger.audit("kyc.submitted", { userId, merchantId });

      return { success: true, message: "KYC submitted for review" };
    });
  }

  // ==================== GET KYC STATUS ====================
  async getKYCStatus(userId: string, merchantId: string) {
    return this.shardRouter.executeScoped(userId, async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
        select: {
          kycStatus: true,
          isVerified: true,
          verifiedAt: true,
        },
      });

      if (!merchant) throw new Error("Merchant not found");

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
  async resubmitKYC(
    userId: string,
    merchantId: string,
    data: NormalizedKYCSubmission,
  ) {
    return this.shardRouter.executeScoped(userId, async (db) => {
      const merchant = await db.merchant.findUnique({
        where: { id: merchantId },
      });

      if (!merchant) throw new Error("Merchant not found");

      if (merchant.kycStatus !== "REJECTED")
        throw new Error("Can only resubmit rejected KYC applications");

      // update merchant status back to NOT_STARTED to allow resubmission
      await db.merchant.update({
        where: { id: merchantId },
        data: { kycStatus: "NOT_STARTED" },
      });

      // Submit new KYC
      return this.submit(userId, merchantId, data);
    });
  }
}

export default KYCService;
