"use strict";
// backend/services/merchant/src/service/kyc.service.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.KYCService = void 0;
const shard_router_1 = require("@shared/database/shard-router");
const logger_1 = require("@shared/logger/logger");
const domain_events_1 = require("@shared/domain/events/domain.events");
const prisma_1 = require("@shared/generated/prisma");
// import { KYCStatus } from "@shared/domain/environment/kyc-status";
class KYCService {
    // ==================== SUBMIT KYC ====================
    static async submit(userId, merchantId, data) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
            });
            if (!merchant)
                throw new Error("Merchant not found");
            if (merchant.kycStatus !== prisma_1.KYCStatus.NOT_STARTED) {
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
            logger_1.AuditLogger.audit("kyc.submitted", { userId, merchantId });
            return {
                success: true,
                message: "KYC submitted for review",
            };
        });
    }
    // ==================== APPROVE KYC ====================
    static async approve(adminId, merchantId, limitedLive = false) {
        // PHASE 1: global lookup
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { id: true, userId: true },
            });
            if (!merchant)
                return null;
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
            await domain_events_1.DomainEvents.emit("merchant.kyc.approved", {
                merchantId: merchant.id,
                userId: merchant.userId,
                limitedLive,
            });
            logger_1.AuditLogger.audit("kyc.approved", {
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
    static async reject(adminId, merchantId, reason) {
        // PHASE 1: global lookup
        const result = await this.shardRouter.executeGlobal(async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: { id: true, userId: true },
            });
            if (!merchant)
                return null;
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
            logger_1.AuditLogger.audit("kyc.rejected", {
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
    static async getKYCStatus(userId, merchantId) {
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
    static async resubmitKYC(userId, merchantId, kycData) {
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
exports.KYCService = KYCService;
KYCService.shardRouter = new shard_router_1.ShardRouter();
exports.default = KYCService;
