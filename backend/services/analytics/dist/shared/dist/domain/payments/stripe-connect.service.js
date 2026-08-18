"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StripeConnectService = void 0;
const prisma_1 = require("../../generated/prisma");
const logger_1 = require("../../logger/logger");
class StripeConnectService {
    constructor(stripeService, shardRouter, appBaseUrl) {
        this.stripeService = stripeService;
        this.shardRouter = shardRouter;
        this.appBaseUrl = appBaseUrl;
    }
    async ensureConnectedAccount(userId, merchantId) {
        return this.shardRouter.executeScoped(userId, async (db) => {
            const merchant = await db.merchant.findUnique({
                where: { id: merchantId },
                select: {
                    stripeConnectedAccountId: true,
                    businessEmail: true,
                    businessCountry: true,
                },
            });
            if (!merchant)
                throw new Error("Merchant not found");
            if (merchant.stripeConnectedAccountId)
                return merchant.stripeConnectedAccountId;
            const account = await this.stripeService.createConnectedAccount({
                country: merchant.businessCountry,
                email: merchant.businessEmail ?? undefined,
            });
            await db.merchant.update({
                where: { id: merchantId },
                data: {
                    stripeConnectedAccountId: account.id,
                    stripeOnboardingStatus: prisma_1.StripeOnboardingStatus.IN_PROGRESS,
                    stripeChargesEnabled: false,
                    stripePayoutsEnabled: false,
                    stripeDetailsSubmitted: false,
                },
            });
            logger_1.AuditLogger.audit("merchant.stripe_account.created", {
                actor: "system",
                actorType: "SYSTEM",
                merchantId,
                resource: "stripe_connected_account",
                resourceId: account.id,
                metadata: {
                    serviceAgreement: "recipient",
                    capability: "transfers",
                },
            });
            return account.id;
        });
    }
    async createOnboardingLink(userId, merchantId) {
        const connectedAccountId = await this.ensureConnectedAccount(userId, merchantId);
        const link = await this.stripeService.createAccountLink({
            accountId: connectedAccountId,
            refreshUrl: `${this.appBaseUrl}/dashboard/settings/payouts/refresh`,
            returnUrl: `${this.appBaseUrl}/dashboard/settings/payouts/complete`,
            type: "account_onboarding",
        });
        return link.url;
    }
    async createAccountUpdateLink(userId, merchantId) {
        const connectedAccountId = await this.ensureConnectedAccount(userId, merchantId);
        const link = await this.stripeService.createAccountLink({
            accountId: connectedAccountId,
            refreshUrl: `${this.appBaseUrl}/dashboard/settings/payouts/refresh`,
            returnUrl: `${this.appBaseUrl}/dashboard/settings/payouts/complete`,
            type: "account_update",
        });
        return link.url;
    }
    /** Called from the account.updated Connect webhook — the only reliable
     *  completion signal. The return_url redirect only means the merchant
     *  exited the flow, not that requirements are satisfied. */
    async syncAccountStatus(account) {
        const merchant = await this.shardRouter.executeGlobal((db) => db.merchant.findFirst({
            where: { stripeConnectedAccountId: account.id },
            select: { id: true, userId: true },
        }));
        if (!merchant) {
            logger_1.Logger.warn("account.updated for unknown connected account", {
                accountId: account.id,
            });
            return;
        }
        const currentlyDue = account.requirements?.currently_due?.length ?? 0;
        const disabledReason = account.requirements?.disabled_reason ?? null;
        const transfersStatus = account.capabilities?.transfers ?? null;
        const transfersEnabled = transfersStatus === "active";
        const payoutsEnabled = account.payouts_enabled === true;
        const detailsSubmitted = account.details_submitted === true;
        const chargesEnabled = account.charges_enabled === true;
        let status;
        if (transfersEnabled &&
            payoutsEnabled &&
            currentlyDue === 0 &&
            !disabledReason) {
            status = prisma_1.StripeOnboardingStatus.COMPLETE;
        }
        else if (disabledReason ||
            currentlyDue > 0 ||
            !transfersEnabled ||
            !payoutsEnabled) {
            status = prisma_1.StripeOnboardingStatus.RESTRICTED;
        }
        else {
            status = prisma_1.StripeOnboardingStatus.IN_PROGRESS;
        }
        const bankAccount = account.external_accounts?.data.find((externalAccount) => externalAccount.object === "bank_account");
        await this.shardRouter.executeScoped(merchant.userId, (db) => db.merchant.update({
            where: { id: merchant.id },
            data: {
                stripeOnboardingStatus: status,
                stripeChargesEnabled: chargesEnabled,
                stripeTransfersEnabled: transfersEnabled,
                stripePayoutsEnabled: payoutsEnabled,
                stripeDetailsSubmitted: detailsSubmitted,
                stripeRequirementsDue: account.requirements?.currently_due ?? [],
                stripeRequirementsEventuallyDue: account.requirements?.eventually_due ?? [],
                stripeRequirementsErrors: account.requirements?.errors?.map((error) => ({
                    code: error.code,
                    reason: error.reason,
                    requirement: error.requirement,
                })) ?? [],
                stripeDisabledReason: account.requirements?.disabled_reason ?? null,
                payoutBankLast4: bankAccount?.last4 ?? null,
                payoutBankName: bankAccount?.bank_name ?? null,
            },
        }));
        logger_1.AuditLogger.audit("merchant.stripe_account.status_synced", {
            actor: "stripe_webhook",
            actorType: "SYSTEM",
            merchantId: merchant.id,
            resource: "stripe_connected_account",
            resourceId: account.id,
            metadata: {
                status,
                serviceAgreement: "recipient",
                transfersStatus,
                payoutsEnabled,
                detailsSubmitted,
                currentlyDue,
                disabledReason,
            },
        });
    }
    async getConnectStatus(userId, merchantId) {
        const merchant = await this.shardRouter.executeScoped(userId, (db) => db.merchant.findUnique({
            where: { id: merchantId },
            select: {
                stripeOnboardingStatus: true,
                stripeChargesEnabled: true,
                stripePayoutsEnabled: true,
                stripeDetailsSubmitted: true,
                payoutBankLast4: true,
                payoutBankName: true,
            },
        }));
        if (!merchant)
            throw new Error("Merchant not found");
        return merchant;
    }
}
exports.StripeConnectService = StripeConnectService;
