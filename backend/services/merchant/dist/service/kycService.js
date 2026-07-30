"use strict";
// backend/services/merchant/src/service/kyc.service.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.KYCService = void 0;
const logger_1 = require("@shared/logger/logger");
const prisma_1 = require("@shared/generated/prisma");
// import { KYCStatus } from "@shared/domain/environment/kyc-status";
class KYCService {
    constructor(shardRouter) {
        this.shardRouter = shardRouter;
    }
    async findUnownedUrls(userId, merchantId, urls) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const owned = await db.merchantDocument.findMany({
                where: { merchantId, url: { in: urls } },
                select: { url: true },
            });
            const ownedSet = new Set(owned.map((d) => d.url));
            return urls.filter((u) => !ownedSet.has(u));
        });
    }
    extractDocumentUrls(normalized) {
        const docs = JSON.parse(normalized.documents);
        return [
            docs.identityDocument,
            docs.proofOfAddress,
            docs.businessRegistrationCertificate,
        ];
    }
    // ==================== SUBMIT KYC ====================
    async submit(userId, merchantId, data) {
        // ownership check happens before we touch the transaction —
        // no reason to hold a scoped connection open for an auth check
        const urls = this.extractDocumentUrls(data);
        const unowned = await this.findUnownedUrls(userId, merchantId, urls);
        if (unowned.length > 0) {
            throw new Error(`One or more documents are not associated with your account: ${unowned.join(", ")}`);
        }
        return this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
            });
            if (!merchant)
                throw new Error("Merchant not found");
            if (merchant.kycStatus !== prisma_1.KYCStatus.NOT_STARTED) {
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
            }
            catch (err) {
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
            logger_1.AuditLogger.audit("kyc.submitted", { userId, merchantId });
            return { success: true, message: "KYC submitted for review" };
        });
    }
    // ==================== GET KYC STATUS ====================
    async getKYCStatus(userId, merchantId) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: {
                    kycStatus: true,
                    isVerified: true,
                    verifiedAt: true,
                },
            });
            if (!merchant)
                throw new Error("Merchant not found");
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
    async resubmitKYC(userId, merchantId, data) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
            });
            if (!merchant)
                throw new Error("Merchant not found");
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
exports.KYCService = KYCService;
exports.default = KYCService;
