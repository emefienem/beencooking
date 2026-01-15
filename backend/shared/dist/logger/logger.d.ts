import winston from "winston";
import { Request, Response, NextFunction } from "express";
import { AuditService } from "./audit";
import { ApiKeyEnvironment } from "@shared/generated/prisma";
import { ShardRouter } from "@shared/database/shard-router";
export declare function getShardRouter(): ShardRouter;
export declare function getAuditService(): AuditService;
/** ==================== CREATE LOGGER ==================== */
export declare const logger: winston.Logger;
export declare class Logger {
    static info(message: string, meta?: Record<string, any>): void;
    static error(message: string, error?: Error | unknown, meta?: Record<string, any>): void;
    static warn(message: string, meta?: Record<string, any>): void;
    static http(message: string, meta?: Record<string, any>): void;
    static debug(message: string, meta?: Record<string, any>): void;
    static payment(event: string, meta: Record<string, any>): void;
    static security(event: string, meta?: Record<string, any>): void;
    static audit(action: string, meta?: Record<string, any>): void;
    private static sanitizeMeta;
}
/** ==================== HTTP REQUEST LOGGING MIDDLEWARE ==================== */
export declare function requestLogger(req: Request, res: Response, next: NextFunction): void;
export declare function errorLogger(error: Error, req: Request, res: Response, next: NextFunction): void;
/** ==================== PAYMENT LOGGING HELPERS ==================== */
export declare const PaymentLogger: {
    intentCreated(merchantId: string, intentId: string, amount: number): void;
    paymentProcessing(intentId: string, paymentMethod: string): void;
    paymentCompleted(intentId: string, transactionId: string, amount: number): void;
    paymentFailed(intentId: string, reason: string): void;
    refundCreated(transactionId: string, amount: number, reason: string): void;
};
/** ==================== SECURITY LOGGING HELPERS ==================== */
export declare const SecurityLogger: {
    systemEvent(action: string, meta: Record<string, any>): void;
    loginAttempt(email: string, success: boolean, ip?: string): void;
    twoFactorEnabled(userId: string): void;
    twoFactorDisabled(userId: string): void;
    apiKeyCreated(merchantId: string, environment: ApiKeyEnvironment): void;
    apiKeyRevoked(merchantId: string, environment?: string): void;
    suspiciousActivity(reason: string, meta?: Record<string, any>): void;
    rateLimitExceeded(ip: string, endpoint: string): void;
    unauthorizedAccess(ip: string, endpoint: string): void;
};
/** ==================== AUDIT LOGGING HELPERS ==================== */
export declare const AuditLogger: {
    audit(action: string, meta: Record<string, any>): void;
};
/** ==================== PERFORMANCE LOGGING ==================== */
export declare class PerformanceLogger {
    private startTime;
    private operation;
    private meta;
    constructor(operation: string, meta?: Record<string, any>);
    end(additionalMeta?: Record<string, any>): void;
}
//# sourceMappingURL=logger.d.ts.map