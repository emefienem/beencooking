"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailService = void 0;
const jsx_runtime_1 = require("react/jsx-runtime");
// backend/services/email/src/service/email.service.ts
const render_1 = require("@react-email/render");
const logger_1 = require("@shared/logger/logger");
const payment_succeeded_merchant_email_1 = __importDefault(require("../templates/payment.succeeded.merchant.email"));
const dispute_opened_email_1 = require("../templates/dispute.opened.email");
const password_reset_email_1 = require("../templates/password.reset.email");
const transactional_1 = require("../templates/transactional");
const security_1 = require("../templates/security");
const support_1 = require("../templates/support");
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000]; // 1m, 5m, 30m
function formatMoney(amount, currency) {
    return new Intl.NumberFormat("en-IE", {
        style: "currency",
        currency,
    }).format(amount);
}
class EmailService {
    constructor(shardRouter, provider, fromAddress = process.env.EMAIL_FROM_ADDRESS ??
        "EBINUM <onboarding@resend.dev>") {
        this.shardRouter = shardRouter;
        this.provider = provider;
        this.fromAddress = fromAddress;
    }
    async dispatch(params) {
        const html = await (0, render_1.render)(params.element);
        const text = await (0, render_1.render)(params.element, { plainText: true });
        try {
            await this.shardRouter.executeScoped(params.shardKey, async (db) => {
                let log;
                try {
                    log = await db.emailLog.create({
                        data: {
                            recipientEmail: params.to,
                            recipientType: params.recipientType,
                            merchantId: params.merchantId,
                            userId: params.userId,
                            template: params.template,
                            category: params.category,
                            subject: params.subject,
                            idempotencyKey: params.idempotencyKey,
                            metadata: params.metadata,
                            status: "PENDING",
                            attempts: 0,
                            htmlContent: html,
                            textContent: text,
                        },
                    });
                }
                catch (err) {
                    if (err.code !== "P2002") {
                        throw err;
                    }
                    log = await db.emailLog.findUnique({
                        where: {
                            idempotencyKey: params.idempotencyKey,
                        },
                    });
                    if (!log) {
                        throw err;
                    }
                    if (log.status === "SENT") {
                        logger_1.Logger.info("Email already confirmed sent, skipping duplicate", {
                            idempotencyKey: params.idempotencyKey,
                            emailLogId: log.id,
                            providerMessageId: log.providerMessageId,
                        });
                        return;
                    }
                    if (log.attempts >= log.maxAttempts) {
                        logger_1.Logger.warn("Email already exists but has exhausted its delivery attempts", {
                            idempotencyKey: params.idempotencyKey,
                            emailLogId: log.id,
                            status: log.status,
                            attempts: log.attempts,
                            maxAttempts: log.maxAttempts,
                        });
                        return;
                    }
                    logger_1.Logger.info("Existing email delivery is not confirmed sent", {
                        idempotencyKey: params.idempotencyKey,
                        emailLogId: log.id,
                        status: log.status,
                        attempts: log.attempts,
                    });
                }
                const claimed = await db.emailLog.updateMany({
                    where: {
                        id: log.id,
                        status: {
                            in: ["PENDING", "RETRYING"],
                        },
                        attempts: {
                            lt: log.maxAttempts,
                        },
                    },
                    data: {
                        status: "PENDING",
                        attempts: {
                            increment: 1,
                        },
                        lastAttemptAt: new Date(),
                    },
                });
                if (claimed.count !== 1) {
                    const current = await db.emailLog.findUnique({
                        where: {
                            id: log.id,
                        },
                    });
                    if (current?.status === "SENT") {
                        logger_1.Logger.info("Email was sent by another worker, skipping", {
                            idempotencyKey: params.idempotencyKey,
                            emailLogId: log.id,
                            providerMessageId: current.providerMessageId,
                        });
                    }
                    else {
                        logger_1.Logger.info("Email delivery already claimed by another worker", {
                            idempotencyKey: params.idempotencyKey,
                            emailLogId: log.id,
                            status: current?.status,
                        });
                    }
                    return;
                }
                const attempt = log.attempts + 1;
                let result;
                try {
                    result = await this.provider.send({
                        to: params.to,
                        from: this.fromAddress,
                        subject: params.subject,
                        html,
                        text,
                        // If EmailProvider supports provider-level idempotency,
                        // pass params.idempotencyKey here as well.
                        //
                        // idempotencyKey: params.idempotencyKey,
                    });
                }
                catch (err) {
                    const exhausted = attempt >= log.maxAttempts;
                    /*
                     * If the provider throws, delivery is UNKNOWN.
                     *
                     * We must NOT mark it SENT.
                     *
                     * We also must NOT assume it was definitely not delivered.
                     * A retry may therefore produce a duplicate if the provider
                     * accepted the message before the connection failed.
                     */
                    await db.emailLog.update({
                        where: {
                            id: log.id,
                        },
                        data: {
                            status: exhausted ? "FAILED" : "RETRYING",
                            nextRetryAt: exhausted
                                ? null
                                : new Date(Date.now() +
                                    RETRY_DELAYS_MS[Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1)]),
                            errorMessage: err.message,
                        },
                    });
                    logger_1.Logger.error("Email provider threw during delivery", {
                        template: params.template,
                        to: params.to,
                        emailLogId: log.id,
                        attempt,
                        exhausted,
                        error: err.message,
                    });
                    return;
                }
                if (result.success) {
                    await db.emailLog.update({
                        where: {
                            id: log.id,
                        },
                        data: {
                            status: "SENT",
                            sentAt: new Date(),
                            nextRetryAt: null,
                            errorMessage: null,
                            providerMessageId: result.providerMessageId,
                        },
                    });
                    logger_1.Logger.info("Email sent successfully", {
                        template: params.template,
                        to: params.to,
                        emailLogId: log.id,
                        attempt,
                        providerMessageId: result.providerMessageId,
                    });
                    return;
                }
                /* provider explicitly rejected/failed the send */
                const exhausted = attempt >= log.maxAttempts;
                const retryIndex = Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1);
                const nextRetryAt = exhausted
                    ? null
                    : new Date(Date.now() + RETRY_DELAYS_MS[retryIndex]);
                await db.emailLog.update({
                    where: {
                        id: log.id,
                    },
                    data: {
                        status: exhausted ? "FAILED" : "RETRYING",
                        nextRetryAt,
                        errorMessage: result.error,
                    },
                });
                logger_1.Logger.warn("Email send failed", {
                    template: params.template,
                    to: params.to,
                    emailLogId: log.id,
                    attempt,
                    maxAttempts: log.maxAttempts,
                    exhausted,
                    nextRetryAt,
                    error: result.error,
                });
            });
        }
        catch (err) {
            /** email failures must not break the payment/authentication flow */
            logger_1.Logger.error("Email dispatch failed unexpectedly", {
                template: params.template,
                idempotencyKey: params.idempotencyKey,
                error: err.message,
            });
        }
    }
    /** Called by a scheduled job */
    async processRetries() {
        const now = new Date();
        await this.shardRouter.executeAcrossShards(async (db) => {
            try {
                const stalePendingCutoff = new Date(now.getTime() - 5 * 60_000);
                const due = await db.emailLog.findMany({
                    where: {
                        OR: [
                            {
                                status: "RETRYING",
                                nextRetryAt: {
                                    lte: now,
                                },
                            },
                            {
                                status: "PENDING",
                                lastAttemptAt: {
                                    lte: stalePendingCutoff,
                                },
                            },
                        ],
                    },
                    orderBy: {
                        lastAttemptAt: "asc",
                    },
                    take: 100,
                });
                for (const logRow of due) {
                    if (logRow.attempts >= logRow.maxAttempts) {
                        await db.emailLog.updateMany({
                            where: {
                                id: logRow.id,
                                status: {
                                    in: ["PENDING", "RETRYING"],
                                },
                            },
                            data: {
                                status: "FAILED",
                                nextRetryAt: null,
                            },
                        });
                        logger_1.Logger.error("Email permanently failed after max attempts", {
                            emailLogId: logRow.id,
                            template: logRow.template,
                            attempts: logRow.attempts,
                            maxAttempts: logRow.maxAttempts,
                        });
                        continue;
                    }
                    if (!logRow.htmlContent || !logRow.textContent) {
                        await db.emailLog.updateMany({
                            where: {
                                id: logRow.id,
                                status: {
                                    in: ["PENDING", "RETRYING"],
                                },
                            },
                            data: {
                                status: "FAILED",
                                nextRetryAt: null,
                                errorMessage: "Cannot retry email: rendered HTML/text content is missing",
                            },
                        });
                        logger_1.Logger.error("Email retry failed because rendered content is missing", {
                            emailLogId: logRow.id,
                            template: logRow.template,
                        });
                        continue;
                    }
                    const claimed = await db.emailLog.updateMany({
                        where: {
                            id: logRow.id,
                            status: logRow.status,
                            attempts: logRow.attempts,
                            ...(logRow.status === "RETRYING"
                                ? {
                                    nextRetryAt: {
                                        lte: now,
                                    },
                                }
                                : {}),
                        },
                        data: {
                            status: "PENDING",
                            attempts: {
                                increment: 1,
                            },
                            lastAttemptAt: new Date(),
                            nextRetryAt: null,
                        },
                    });
                    if (claimed.count !== 1) {
                        logger_1.Logger.info("Email retry already claimed by another worker", {
                            emailLogId: logRow.id,
                            template: logRow.template,
                        });
                        continue;
                    }
                    const attempt = logRow.attempts + 1;
                    try {
                        const result = await this.provider.send({
                            to: logRow.recipientEmail,
                            from: this.fromAddress,
                            subject: logRow.subject,
                            html: logRow.htmlContent,
                            text: logRow.textContent,
                            // idempotencyKey: logRow.idempotencyKey,
                        });
                        if (result.success) {
                            await db.emailLog.update({
                                where: {
                                    id: logRow.id,
                                },
                                data: {
                                    status: "SENT",
                                    sentAt: new Date(),
                                    nextRetryAt: null,
                                    errorMessage: null,
                                    providerMessageId: result.providerMessageId,
                                },
                            });
                            logger_1.Logger.info("Email retry succeeded", {
                                emailLogId: logRow.id,
                                template: logRow.template,
                                attempt,
                                providerMessageId: result.providerMessageId,
                            });
                            continue;
                        }
                        const exhausted = attempt >= logRow.maxAttempts;
                        const retryIndex = Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1);
                        const nextRetryAt = exhausted
                            ? null
                            : new Date(Date.now() + RETRY_DELAYS_MS[retryIndex]);
                        await db.emailLog.update({
                            where: {
                                id: logRow.id,
                            },
                            data: {
                                status: exhausted ? "FAILED" : "RETRYING",
                                nextRetryAt,
                                errorMessage: result.error,
                            },
                        });
                        logger_1.Logger.warn("Email retry failed", {
                            emailLogId: logRow.id,
                            template: logRow.template,
                            attempt,
                            maxAttempts: logRow.maxAttempts,
                            exhausted,
                            nextRetryAt,
                            error: result.error,
                        });
                    }
                    catch (err) {
                        const exhausted = attempt >= logRow.maxAttempts;
                        const retryIndex = Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1);
                        const nextRetryAt = exhausted
                            ? null
                            : new Date(Date.now() + RETRY_DELAYS_MS[retryIndex]);
                        await db.emailLog.update({
                            where: {
                                id: logRow.id,
                            },
                            data: {
                                status: exhausted ? "FAILED" : "RETRYING",
                                nextRetryAt,
                                errorMessage: err.message,
                            },
                        });
                        logger_1.Logger.error("Email retry provider exception", {
                            emailLogId: logRow.id,
                            template: logRow.template,
                            attempt,
                            maxAttempts: logRow.maxAttempts,
                            exhausted,
                            nextRetryAt,
                            error: err.message,
                        });
                    }
                }
            }
            catch (err) {
                logger_1.Logger.error("Email retry shard processing failed", {
                    error: err.message,
                });
            }
        });
    }
    // ==================== PAYMENT LIFECYCLE (event-driven) ====================
    async sendPaymentSucceededMerchantEmail(params) {
        await this.dispatch({
            to: params.merchantEmail,
            recipientType: "MERCHANT",
            shardKey: params.merchantUserId,
            merchantId: params.merchantId,
            template: "payment-succeeded-merchant",
            category: "TRANSACTIONAL",
            subject: `You received ${formatMoney(params.amount, params.currency)}`,
            idempotencyKey: `payment-succeeded:${params.transactionId}:merchant`,
            element: ((0, jsx_runtime_1.jsx)(payment_succeeded_merchant_email_1.default, { merchantBusinessName: params.merchantBusinessName, amount: formatMoney(params.amount, params.currency), netAmount: formatMoney(params.netAmount, params.currency), transactionId: params.transactionId, paymentMethod: params.paymentMethod, environment: params.environment })),
        });
    }
    /**
     * BLOCKED on a schema gap — see integration notes. Call this with
     * customerEmail = undefined/null and it no-ops cleanly; nothing breaks,
     * it just doesn't send until customer email capture exists upstream.
     */
    async sendPaymentReceiptCustomerEmail(params) {
        if (!params.customerEmail) {
            logger_1.Logger.info("Skipping customer receipt — no customer email captured", {
                transactionId: params.transactionId,
            });
            return;
        }
        await this.dispatch({
            to: params.customerEmail,
            recipientType: "CUSTOMER",
            shardKey: params.merchantUserId,
            merchantId: params.merchantId,
            template: "payment-receipt-customer",
            category: "TRANSACTIONAL",
            subject: `Receipt from ${params.merchantBusinessName}`,
            idempotencyKey: `payment-succeeded:${params.transactionId}:customer`,
            element: ((0, jsx_runtime_1.jsx)(transactional_1.PaymentReceiptCustomerEmail, { merchantBusinessName: params.merchantBusinessName, amount: formatMoney(params.amount, params.currency), transactionId: params.transactionId })),
        });
    }
    async sendPaymentFailedMerchantEmail(params) {
        await this.dispatch({
            to: params.merchantEmail,
            recipientType: "MERCHANT",
            shardKey: params.merchantUserId,
            merchantId: params.merchantId,
            template: "payment-failed-merchant",
            category: "TRANSACTIONAL",
            subject: `Payment of ${formatMoney(params.amount, params.currency)} failed`,
            idempotencyKey: `payment-failed:${params.transactionId}:merchant`,
            element: ((0, jsx_runtime_1.jsx)(transactional_1.PaymentFailedMerchantEmail, { merchantBusinessName: params.merchantBusinessName, amount: formatMoney(params.amount, params.currency), failureReason: params.failureReason, transactionId: params.transactionId })),
        });
    }
    async sendRefundIssuedMerchantEmail(params) {
        await this.dispatch({
            to: params.merchantEmail,
            recipientType: "MERCHANT",
            shardKey: params.merchantUserId,
            merchantId: params.merchantId,
            template: "refund-issued-merchant",
            category: "TRANSACTIONAL",
            subject: `Refund issued: ${formatMoney(params.amount, params.currency)}`,
            idempotencyKey: `refund-issued:${params.refundId}:merchant`,
            element: ((0, jsx_runtime_1.jsx)(transactional_1.RefundIssuedMerchantEmail, { merchantBusinessName: params.merchantBusinessName, amount: formatMoney(params.amount, params.currency), transactionId: params.transactionId, reason: params.reason })),
        });
    }
    async sendDisputeOpenedEmail(params) {
        await this.dispatch({
            to: params.merchantEmail,
            recipientType: "MERCHANT",
            shardKey: params.merchantUserId,
            merchantId: params.merchantId,
            template: "dispute-opened",
            category: "TRANSACTIONAL",
            subject: `Action needed: dispute opened for ${formatMoney(params.amount, params.currency)}`,
            idempotencyKey: `dispute-opened:${params.disputeId}`,
            element: ((0, jsx_runtime_1.jsx)(dispute_opened_email_1.DisputeOpenedEmail, { merchantBusinessName: params.merchantBusinessName, amount: formatMoney(params.amount, params.currency), reason: params.reason, transactionId: params.transactionId, dashboardUrl: params.dashboardUrl })),
        });
    }
    async sendDisputeResolvedEmail(params) {
        await this.dispatch({
            to: params.merchantEmail,
            recipientType: "MERCHANT",
            shardKey: params.merchantUserId,
            merchantId: params.merchantId,
            template: "dispute-resolved",
            category: "TRANSACTIONAL",
            subject: params.outcome === "MERCHANT_WON"
                ? "Dispute resolved in your favor"
                : "Dispute resolved — chargeback applied",
            idempotencyKey: `dispute-resolved:${params.disputeId}`,
            element: ((0, jsx_runtime_1.jsx)(transactional_1.DisputeResolvedEmail, { merchantBusinessName: params.merchantBusinessName, outcome: params.outcome, amount: formatMoney(params.amount, params.currency), transactionId: params.transactionId })),
        });
    }
    // ==================== AUTH LIFECYCLE (direct-call) ====================
    async sendSignUpConfirmationEmail(params) {
        const dashboardUrl = params.dashboardUrl ??
            process.env.DASHBOARD_URL ??
            "http://localhost:5173/dashboard";
        const supportUrl = process.env.SUPPORT_URL ?? "http://localhost:5173/support";
        await this.dispatch({
            to: params.email,
            recipientType: "ADMIN",
            shardKey: params.userId,
            userId: params.userId,
            template: "signup-confirmation",
            category: "SECURITY",
            subject: "Welcome to EBINUM — Your account is ready",
            idempotencyKey: `signup:${params.userId}`,
            element: ((0, jsx_runtime_1.jsx)(security_1.SignUpConfirmationEmail, { email: params.email, dashboardUrl: dashboardUrl, supportUrl: supportUrl })),
        });
    }
    async sendLoginAlert(params) {
        const supportUrl = process.env.SUPPORT_URL ?? "http://localhost:5173/support";
        await this.dispatch({
            to: params.email,
            recipientType: "ADMIN",
            shardKey: params.userId,
            userId: params.userId,
            template: "login-alert",
            category: "SECURITY",
            subject: "New sign-in to your EBINUM account",
            idempotencyKey: `login-alert:${params.userId}:${params.timestamp}`,
            element: ((0, jsx_runtime_1.jsx)(security_1.LoginAlertEmail, { timestamp: params.timestamp, ipAddress: params.ipAddress, location: params.location, device: params.device, supportUrl: supportUrl })),
        });
    }
    async sendPasswordResetEmail(params) {
        const appUrl = process.env.APP_URL ?? "http://localhost:5173";
        const resetUrl = `${appUrl}/reset-password?token=${params.resetToken}`;
        const expiresInMinutes = params.expiresInMinutes ?? 30;
        await this.dispatch({
            to: params.email,
            recipientType: "ADMIN",
            shardKey: params.userId,
            userId: params.userId,
            template: "password-reset",
            category: "SECURITY",
            subject: "Reset your EBINUM password",
            idempotencyKey: `password-reset:${params.resetToken}`,
            element: ((0, jsx_runtime_1.jsx)(password_reset_email_1.PasswordResetEmail, { resetUrl: resetUrl, expiresInMinutes: expiresInMinutes })),
        });
    }
    async sendPasswordChangedEmail(params) {
        const supportUrl = process.env.SUPPORT_URL ?? "http://localhost:5173/support";
        await this.dispatch({
            to: params.email,
            recipientType: "ADMIN",
            shardKey: params.userId,
            userId: params.userId,
            template: "password-changed",
            category: "SECURITY",
            subject: "Your EBINUM password was changed",
            idempotencyKey: `password-changed:${params.userId}:${params.timestamp}`,
            element: ((0, jsx_runtime_1.jsx)(security_1.PasswordChangedEmail, { timestamp: params.timestamp, supportUrl: supportUrl })),
        });
    }
    async sendTwoFactorToggledEmail(params) {
        const supportUrl = process.env.SUPPORT_URL ?? "http://localhost:5173/support";
        await this.dispatch({
            to: params.email,
            recipientType: "ADMIN",
            shardKey: params.userId,
            userId: params.userId,
            template: params.enabled ? "2fa-enabled" : "2fa-disabled",
            category: "SECURITY",
            subject: `Two-factor authentication ${params.enabled ? "enabled" : "disabled"}`,
            idempotencyKey: `2fa-toggled:${params.userId}:${params.timestamp}`,
            element: ((0, jsx_runtime_1.jsx)(security_1.TwoFactorToggledEmail, { enabled: params.enabled, timestamp: params.timestamp, supportUrl: supportUrl })),
        });
    }
    async sendSupportTicketCreatedEmail(params) {
        const supportUrl = process.env.SUPPORT_URL ?? "http://localhost:5173/support";
        await this.dispatch({
            to: params.email,
            recipientType: "ADMIN",
            shardKey: params.userId,
            userId: params.userId,
            template: "support-ticket-created",
            category: "SECURITY",
            subject: `Support request received — ${params.subject}`,
            idempotencyKey: `support-ticket-created:${params.ticketId}`,
            element: ((0, jsx_runtime_1.jsx)(support_1.SupportTicketCreatedEmail, { ticketId: params.ticketId, subject: params.subject, category: params.category, message: params.message, supportUrl: supportUrl })),
        });
    }
}
exports.EmailService = EmailService;
