import { AdminRole, Environment, MerchantTier, RiskLevel, TransactionStatus } from "@shared/generated/prisma";
export interface AdminPermissions {
    canViewTransactions: boolean;
    canModifyMerchants: boolean;
    canSuspendMerchants: boolean;
    canDeactivateMerchants: boolean;
    canModifyRiskEngine: boolean;
    canViewAuditLogs: boolean;
    canManageAdmins: boolean;
    canToggleSystemFeatures: boolean;
}
export interface AdminSession {
    adminId: string;
    role: AdminRole;
    email: string;
    sessionToken: string;
    expiresAt: Date;
    ipAddress: string;
    twoFactorVerified: boolean;
}
export interface SystemHealthMetrics {
    transactions: {
        today: number;
        last7Days: number;
        last30Days: number;
    };
    successRate: {
        overall: number;
        last24h: number;
    };
    riskMetrics: {
        highRiskCount: number;
        fraudBlocked: number;
        fraudBlockedValue: number;
    };
    apiMetrics: {
        errorRate5xx: number;
        errorRate4xx: number;
        avgLatencyMs: number;
        p95LatencyMs: number;
    };
    systemStatus: {
        maintenanceMode: boolean;
        paymentsEnabled: boolean;
        riskEngineEnabled: boolean;
        webhooksEnabled: boolean;
        database?: any;
        queues: any;
        uptime: number;
        timestamp: string;
    };
}
export interface MerchantSearchFilters {
    name?: string;
    email?: string;
    merchantId?: string;
    status?: "active" | "suspended" | "review";
    kycStatus?: string;
    tier?: MerchantTier;
    limit?: number;
    offset?: number;
}
export type AdminEnvironmentFilter = "LIVE" | "TEST" | "ALL";
export interface TransactionFilters {
    merchantId?: string;
    riskScore?: {
        min?: number;
        max?: number;
    };
    amount?: {
        min?: number;
        max?: number;
    };
    country?: string;
    decision?: "approved" | "blocked" | "review";
    status?: TransactionStatus;
    environment: AdminEnvironmentFilter;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
}
export interface WhereSearchTransaction {
    merchantId?: string;
    riskScore?: {
        gte?: number;
        lte?: number;
    };
    amount?: {
        gte?: number;
        lte?: number;
    };
    riskLevel?: RiskLevel;
    status?: TransactionStatus;
    environment?: Environment;
    createdAt?: {
        gte?: Date;
        lte?: Date;
    };
}
export interface RiskEngineConfig {
    enabled: boolean;
    mode: "heuristic" | "ml_v1" | "shadow";
    thresholds: {
        low: number;
        medium: number;
        high: number;
        block: number;
    };
    signals: {
        vpn: boolean;
        deviceMismatch: boolean;
        velocity: boolean;
        amountSpike: boolean;
        locationMismatch: boolean;
    };
}
