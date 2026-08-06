import { Environment } from "@shared/generated/prisma";
export interface PaymentSucceededEvent {
    transactionId: string;
    merchantId: string;
    merchantUserId: string;
    merchantEmail: string;
    merchantBusinessName: string;
    amount: number;
    netAmount: number;
    currency: string;
    paymentMethod: string;
    environment: Environment;
    customerEmail?: string | null;
}
export interface PaymentFailedEvent {
    transactionId: string;
    merchantId: string;
    merchantUserId: string;
    merchantEmail: string;
    merchantBusinessName: string;
    amount: number;
    currency: string;
    failureReason: string;
}
export interface DisputeOpenedEvent {
    disputeId: string;
    transactionId: string;
    merchantId: string;
    merchantUserId: string;
    merchantEmail: string;
    merchantBusinessName: string;
    amount: number;
    currency: string;
    reason: string;
    dashboardUrl?: string;
}
export interface DisputeResolvedEvent {
    disputeId: string;
    transactionId: string;
    merchantId: string;
    merchantUserId: string;
    merchantEmail: string;
    merchantBusinessName: string;
    amount: number;
    currency?: string;
    outcome: "MERCHANT_WON" | "CUSTOMER_WON";
}
export interface RefundIssuedEvent {
    refundId: string;
    transactionId: string;
    merchantId: string;
    merchantUserId: string;
    merchantEmail: string;
    merchantBusinessName: string;
    amount: number;
    currency: string;
    reason: string;
}
export interface UserLoginEvent {
    userId: string;
    email: string;
    timestamp: string;
    ipAddress?: string;
    location?: string;
    device?: string;
}
export interface PasswordResetRequestedEvent {
    userId: string;
    email: string;
    resetToken: string;
    expiresInMinutes?: number;
}
export interface PasswordChangedEvent {
    userId: string;
    email: string;
    timestamp: string;
}
export interface TwoFactorToggledEvent {
    userId: string;
    email: string;
    enabled: boolean;
    timestamp: string;
}
