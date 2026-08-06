import { ShardRouter } from "@shared/database/shard-router";
import { Environment } from "@shared/generated/prisma";
import { EmailProvider } from "./email.provider";
export declare class EmailService {
    private shardRouter;
    private provider;
    private fromAddress;
    constructor(shardRouter: ShardRouter, provider: EmailProvider, fromAddress?: string);
    private dispatch;
    /** Called by a scheduled job */
    processRetries(): Promise<void>;
    sendPaymentSucceededMerchantEmail(params: {
        merchantUserId: string;
        merchantId: string;
        merchantEmail: string;
        merchantBusinessName: string;
        amount: number;
        netAmount: number;
        currency: string;
        transactionId: string;
        paymentMethod: string;
        environment: Environment;
    }): Promise<void>;
    /**
     * BLOCKED on a schema gap — see integration notes. Call this with
     * customerEmail = undefined/null and it no-ops cleanly; nothing breaks,
     * it just doesn't send until customer email capture exists upstream.
     */
    sendPaymentReceiptCustomerEmail(params: {
        merchantUserId: string;
        merchantId: string;
        customerEmail?: string | null;
        merchantBusinessName: string;
        amount: number;
        currency: string;
        transactionId: string;
    }): Promise<void>;
    sendPaymentFailedMerchantEmail(params: {
        merchantUserId: string;
        merchantId: string;
        merchantEmail: string;
        merchantBusinessName: string;
        amount: number;
        currency: string;
        transactionId: string;
        failureReason: string;
    }): Promise<void>;
    sendRefundIssuedMerchantEmail(params: {
        merchantUserId: string;
        merchantId: string;
        merchantEmail: string;
        merchantBusinessName: string;
        amount: number;
        currency: string;
        transactionId: string;
        refundId: string;
        reason: string;
    }): Promise<void>;
    sendDisputeOpenedEmail(params: {
        merchantUserId: string;
        merchantId: string;
        merchantEmail: string;
        merchantBusinessName: string;
        amount: number;
        currency: string;
        transactionId: string;
        disputeId: string;
        reason: string;
        dashboardUrl: string;
    }): Promise<void>;
    sendDisputeResolvedEmail(params: {
        merchantUserId: string;
        merchantId: string;
        merchantEmail: string;
        merchantBusinessName: string;
        outcome: "MERCHANT_WON" | "CUSTOMER_WON";
        amount: number;
        currency?: string;
        transactionId: string;
        disputeId: string;
    }): Promise<void>;
    sendSignUpConfirmationEmail(params: {
        userId: string;
        email: string;
        dashboardUrl?: string;
    }): Promise<void>;
    sendLoginAlert(params: {
        userId: string;
        email: string;
        timestamp: string;
        ipAddress?: string;
        location?: string;
        device?: string;
    }): Promise<void>;
    sendPasswordResetEmail(params: {
        userId: string;
        email: string;
        resetToken: string;
        expiresInMinutes?: number;
    }): Promise<void>;
    sendPasswordChangedEmail(params: {
        userId: string;
        email: string;
        timestamp: string;
    }): Promise<void>;
    sendTwoFactorToggledEmail(params: {
        userId: string;
        email: string;
        enabled: boolean;
        timestamp: string;
    }): Promise<void>;
    sendSupportTicketCreatedEmail(params: {
        userId: string;
        email: string;
        ticketId: string;
        category: string;
        subject: string;
        message: string;
    }): Promise<void>;
}
