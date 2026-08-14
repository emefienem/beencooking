// backend/services/merchant/src/merchant.service.ts
import {
  BankAccountVerificationStatus,
  Currency,
  KYCStatus,
  MerchantTier,
  PayoutStatus,
  SupportedCountry,
  TransactionStatus,
} from "@shared/generated/prisma";
import { Decimal } from "@shared/generated/prisma/runtime/library";
import { ShardRouter } from "@shared/database/shard-router";
import { AuditLogger, Logger } from "@shared/logger/logger";
import { CacheService } from "@shared/database/cache-service";
import { DomainEvents } from "@shared/domain/events/domain.events";
import { RedisClient } from "@shared/database/redis";

export interface UpdateBrandingInput {
  displayName?: string;
  logoUrl?: string;
  brandColor?: string;
  supportEmail?: string;
}

export interface ConnectBankAccountInput {
  accountHolderName: string;
  iban: string;
  bankName?: string;
  country: SupportedCountry;
  currency: Currency;
}

export class MerchantService {
  constructor(
    private shardRouter: ShardRouter,
    private cacheService: CacheService,
    private redis: RedisClient,
  ) {}

  async updateMerchant(userId: string, merchantId: string, data: any) {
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
            withdrawThreshold: new Decimal(data.withdrawThreshold),
          }),
        },
      });
    });
  }

  async updateMerchantTier(userId: string, merchantId: string): Promise<void> {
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
      if (merchant.tier === MerchantTier.RESTRICTED) {
        Logger.info(
          "Skipping automatic tier evaluation for restricted merchant",
          {
            merchantId,
          },
        );

        return;
      }

      let newTier: MerchantTier | null = null;
      let reason = "";

      /**
       * NEW -> VERIFIED
       * Automatically upgrade once KYC is approved.
       */
      if (
        merchant.kycStatus === KYCStatus.APPROVED &&
        merchant.tier === MerchantTier.NEW
      ) {
        newTier = MerchantTier.VERIFIED;
        reason = "KYC_APPROVED";
      }

      /**
       * VERIFIED -> ENTERPRISE
       * Automatically upgrade high-volume merchants.
       */
      if (
        merchant.liveBalance.toNumber() > 500_000 &&
        merchant.tier === MerchantTier.VERIFIED
      ) {
        newTier = MerchantTier.ENTERPRISE;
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

      DomainEvents.emit("merchant.updated", {
        merchantId,
      });

      AuditLogger.audit("merchant.tier.updated", {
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

      Logger.info("Merchant tier updated", {
        merchantId,
        oldTier: merchant.tier,
        newTier,
        reason,
      });
    });
  }

  async pauseWebhooks(userId: string, merchantId: string, reason: string) {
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

  async invalidateMerchantCache(merchantId: string) {
    await this.cacheService.invalidateMerchantCache(merchantId);
  }

  /** TODO: create a payout/withdrawal execution code then add this:
   if (merchant.payoutsHeld) {
  throw new Error(`Payouts are held for this merchant: ${merchant.payoutsHeldReason}`);
}
   */

  private isValidHexColor(value: string): boolean {
    return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(value);
  }

  private isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  async getBranding(userId: string, merchantId: string) {
    const merchant = await this.shardRouter.executeScoped(userId, (db) =>
      db.merchant.findUnique({
        where: { id: merchantId },
        select: {
          displayName: true,
          logoUrl: true,
          brandColor: true,
          supportEmail: true,
        },
      }),
    );
    if (!merchant) throw new Error("Merchant not found");
    return merchant;
  }

  async updateBranding(
    userId: string,
    merchantId: string,
    data: UpdateBrandingInput,
  ) {
    if (data.brandColor && !this.isValidHexColor(data.brandColor)) {
      throw new Error("brandColor must be a valid hex color (e.g. #6366F1)");
    }
    if (data.supportEmail && !this.isValidEmail(data.supportEmail)) {
      throw new Error("supportEmail is not a valid email address");
    }

    const normalized = {
      ...(data.displayName !== undefined && {
        displayName: data.displayName.trim(),
      }),
      ...(data.logoUrl !== undefined && { logoUrl: data.logoUrl.trim() }),
      ...(data.brandColor !== undefined && { brandColor: data.brandColor }),
      ...(data.supportEmail !== undefined && {
        supportEmail: data.supportEmail.trim().toLowerCase(),
      }),
    };

    const updated = await this.shardRouter.executeScoped(userId, (db) =>
      db.merchant.update({
        where: { id: merchantId },
        data: normalized,
        select: {
          id: true,
          displayName: true,
          logoUrl: true,
          brandColor: true,
          supportEmail: true,
        },
      }),
    );

    AuditLogger.audit("merchant.branding.updated", {
      actor: "merchant",
      actorType: "MERCHANT",
      merchantId,
      resource: "merchant",
      resourceId: merchantId,
    });

    await this.invalidateMerchantCache(merchantId);
    return updated;
  }
}
