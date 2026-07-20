"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerformanceLogger = exports.AuditLogger = exports.SecurityLogger = exports.PaymentLogger = exports.Logger = exports.logger = void 0;
exports.getShardRouter = getShardRouter;
exports.getAuditService = getAuditService;
exports.requestLogger = requestLogger;
exports.errorLogger = errorLogger;
// backend/shared/src/logger/logger.ts
const winston_1 = __importDefault(require("winston"));
const winston_daily_rotate_file_1 = __importDefault(require("winston-daily-rotate-file"));
const security_middleware_1 = require("../middleware/security.middleware");
const audit_1 = require("./audit");
const shard_router_1 = require("../database/shard-router");
/* ==================== LOGGER CONFIGURATION ==================== */
let _shardRouter = null;
let _auditService = null;
function getShardRouter() {
    if (!_shardRouter)
        _shardRouter = new shard_router_1.ShardRouter();
    return _shardRouter;
}
function getAuditService() {
    if (!_auditService)
        _auditService = new audit_1.AuditService(getShardRouter());
    return _auditService;
}
// define custom log levels
const logLevels = {
    error: 0,
    warn: 1,
    info: 2,
    http: 3,
    debug: 4,
};
// define colors for each log level
const logColors = {
    error: "red",
    warn: "yellow",
    info: "green",
    http: "magenta",
    debug: "blue",
};
winston_1.default.addColors(logColors);
// custom format for development
// const devFormat = winston.format.combine(
//   winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
//   winston.format.colorize({ all: true }),
//   winston.format.printf(
//     (info) => `${info.timestamp} [${info.level}]: ${info.message}`,
//   ),
// );
const devFormat = winston_1.default.format.combine(winston_1.default.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }), winston_1.default.format.colorize({ all: true }), winston_1.default.format.printf((info) => {
    const { timestamp, level, message, ...meta } = info;
    // strip winston's internal symbols/fields, keep only what we actually passed
    const cleanMeta = Object.keys(meta).filter((k) => !k.startsWith("Symbol("));
    const metaStr = cleanMeta.length
        ? " " +
            JSON.stringify(cleanMeta.reduce((acc, k) => ({ ...acc, [k]: meta[k] }), {}))
        : "";
    return `${timestamp} [${level}]: ${message}${metaStr}`;
}));
// custom format for production (JSON)
const prodFormat = winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.errors({ stack: true }), winston_1.default.format.json());
// determine log level based on environment
const level = () => {
    const env = process.env.NODE_ENV || "development";
    return env === "development" ? "debug" : "info";
};
/* ==================== TRANSPORTS ==================== */
const transports = [
    // console transport
    new winston_1.default.transports.Console({
        format: process.env.NODE_ENV === "production" ? prodFormat : devFormat,
    }),
];
// file transport for errors (always enabled)
transports.push(new winston_daily_rotate_file_1.default({
    filename: "logs/error-%DATE%.log",
    datePattern: "YYYY-MM-DD",
    level: "error",
    maxSize: "20m",
    maxFiles: "14d", // keep logs for 14 days
    format: prodFormat,
}));
// file transport for all logs (production only)
if (process.env.NODE_ENV === "production") {
    transports.push(new winston_daily_rotate_file_1.default({
        filename: "logs/combined-%DATE%.log",
        datePattern: "YYYY-MM-DD",
        maxSize: "20m",
        maxFiles: "14d",
        format: prodFormat,
    }));
    // deparate file for HTTP requests
    transports.push(new winston_daily_rotate_file_1.default({
        filename: "logs/http-%DATE%.log",
        datePattern: "YYYY-MM-DD",
        level: "http",
        maxSize: "20m",
        maxFiles: "7d",
        format: prodFormat,
    }));
}
/** ==================== CREATE LOGGER ==================== */
exports.logger = winston_1.default.createLogger({
    level: level(),
    levels: logLevels,
    transports,
});
/* ==================== STRUCTURED LOGGING HELPERS ==================== */
class Logger {
    // info log
    static info(message, meta) {
        exports.logger.info(message, this.sanitizeMeta(meta));
    }
    // error log
    static error(message, error, meta) {
        const errorMeta = error instanceof Error
            ? {
                error: {
                    message: error.message,
                    stack: error.stack,
                    name: error.name,
                },
            }
            : { error };
        exports.logger.error(message, {
            ...this.sanitizeMeta(meta),
            ...errorMeta,
        });
    }
    // warning log
    static warn(message, meta) {
        exports.logger.warn(message, this.sanitizeMeta(meta));
    }
    // HTTP log
    static http(message, meta) {
        exports.logger.http(message, this.sanitizeMeta(meta));
    }
    // debug log
    static debug(message, meta) {
        exports.logger.debug(message, this.sanitizeMeta(meta));
    }
    // payment-specific log (always sanitizes card data)
    static payment(event, meta) {
        exports.logger.info(`[PAYMENT] ${event}`, {
            ...this.sanitizeMeta(meta),
            type: "payment_event",
        });
    }
    // security event log
    static security(event, meta) {
        exports.logger.warn(`[SECURITY] ${event}`, {
            ...this.sanitizeMeta(meta),
            type: "security_event",
        });
    }
    // audit log (for compliance)
    static audit(action, meta) {
        exports.logger.info(`[AUDIT] ${action}`, {
            ...this.sanitizeMeta(meta),
            type: "audit_event",
            timestamp: new Date().toISOString(),
        });
    }
    // sanitize sensitive data from logs
    static sanitizeMeta(meta) {
        if (!meta)
            return {};
        return (0, security_middleware_1.sanitizeCardData)(meta);
    }
}
exports.Logger = Logger;
/** ==================== HTTP REQUEST LOGGING MIDDLEWARE ==================== */
function requestLogger(req, res, next) {
    const startTime = Date.now();
    // log request
    Logger.http("Incoming request", {
        method: req.method,
        url: req.url,
        ip: req.ip,
        userAgent: req.get("user-agent"),
        requestId: req.headers["x-request-id"],
    });
    // capture response
    res.on("finish", () => {
        const duration = Date.now() - startTime;
        const level = res.statusCode >= 400 ? "warn" : "http";
        exports.logger.log(level, "Request completed", {
            method: req.method,
            url: req.url,
            statusCode: res.statusCode,
            duration: `${duration}ms`,
            ip: req.ip,
            requestId: req.headers["x-request-id"],
        });
    });
    next();
}
/* ==================== ERROR LOGGING MIDDLEWARE ==================== */
function errorLogger(error, req, res, next) {
    Logger.error("Unhandled error", error, {
        method: req.method,
        url: req.url,
        ip: req.ip,
        requestId: req.headers["x-request-id"],
        body: req.body,
        query: req.query,
    });
    // don't expose internal errors to client
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({
        error: process.env.NODE_ENV === "production"
            ? "Internal server error"
            : error.message,
        requestId: req.headers["x-request-id"],
    });
}
/** ==================== PAYMENT LOGGING HELPERS ==================== */
exports.PaymentLogger = {
    intentCreated(merchantId, intentId, amount) {
        Logger.payment("Payment intent created", {
            merchantId,
            intentId,
            amount,
        });
    },
    paymentProcessing(intentId, paymentMethod) {
        Logger.payment("Payment processing started", {
            intentId,
            paymentMethod,
        });
    },
    paymentCompleted(intentId, transactionId, amount) {
        Logger.payment("Payment completed", {
            intentId,
            transactionId,
            amount,
        });
    },
    paymentFailed(intentId, reason) {
        Logger.payment("Payment failed", {
            intentId,
            reason,
        });
    },
    refundCreated(transactionId, amount, reason) {
        Logger.payment("Refund created", {
            transactionId,
            amount,
            reason,
        });
    },
};
/** ==================== SECURITY LOGGING HELPERS ==================== */
exports.SecurityLogger = {
    systemEvent(action, meta) {
        Logger.security(action, { ...meta });
    },
    loginAttempt(email, success, ip) {
        Logger.security(`Login ${success ? "successful" : "failed"}`, {
            email,
            success,
            ip,
        });
    },
    twoFactorEnabled(userId) {
        Logger.audit("2FA enabled", { userId });
    },
    twoFactorDisabled(userId) {
        Logger.audit("2FA disabled", { userId });
    },
    apiKeyCreated(merchantId, environment) {
        Logger.audit("API key created", { merchantId, environment });
    },
    apiKeyRevoked(merchantId, environment) {
        Logger.audit("API key revoked", { merchantId, environment });
    },
    suspiciousActivity(reason, meta) {
        Logger.security("Suspicious activity detected", {
            reason,
            ...meta,
        });
    },
    rateLimitExceeded(ip, endpoint) {
        Logger.security("Rate limit exceeded", {
            ip,
            endpoint,
        });
    },
    unauthorizedAccess(ip, endpoint) {
        Logger.security("Unauthorized access attempt", {
            ip,
            endpoint,
        });
    },
};
/** ==================== AUDIT LOGGING HELPERS ==================== */
exports.AuditLogger = {
    audit(action, meta) {
        const { actor, actorType, merchantId, userId, environment, resource, resourceId, ipAddress, userAgent, ...metadata } = meta;
        getAuditService()
            .log({
            action,
            actor,
            actorType,
            merchantId,
            userId,
            environment: environment,
            resource,
            resourceId,
            ipAddress,
            userAgent,
            metadata,
        })
            .catch((err) => {
            Logger.error("Audit log write failed", err, { action, merchantId });
        });
    },
    // balanceChanged(
    //   merchantId: string,
    //   oldBalance: number,
    //   newBalance: number,
    //   reason: string
    // ) {
    //   getAuditService().log({
    //     action: "Balance changed",
    //     resource: "merchant",
    //     resourceId: merchantId,
    //     metadata: {
    //       oldBalance,
    //       newBalance,
    //       difference: newBalance - oldBalance,
    //       reason,
    //     },
    //   });
    // },
    // merchantVerified(merchantId: string) {
    //   getAuditService().log({
    //     action: "Merchant verified",
    //     resource: "merchant",
    //     resourceId: merchantId,
    //   });
    // },
    // merchantSuspended(merchantId: string, reason: string) {
    //   getAuditService().log({
    //     action: "Merchant suspended",
    //     resource: "merchant",
    //     resourceId: merchantId,
    //     metadata: { reason },
    //   });
    // },
    // settingsChanged(userId: string, changes: Record<string, any>) {
    //   getAuditService().log({
    //     action: "Settings changed",
    //     resource: "user",
    //     resourceId: userId,
    //     metadata: changes,
    //   });
    // },
    // dataExported(userId: string, dataType: string) {
    //   getAuditService().log({
    //     action: "Data exported",
    //     resource: "user",
    //     resourceId: userId,
    //     metadata: { dataType },
    //   });
    // },
};
/** ==================== PERFORMANCE LOGGING ==================== */
class PerformanceLogger {
    constructor(operation, meta) {
        this.startTime = Date.now();
        this.operation = operation;
        this.meta = meta || {};
    }
    end(additionalMeta) {
        const duration = Date.now() - this.startTime;
        Logger.info(`${this.operation} completed`, {
            ...this.meta,
            ...additionalMeta,
            duration: `${duration}ms`,
            type: "performance",
        });
        // warn if operation took too long
        if (duration > 1000) {
            Logger.warn(`Slow operation: ${this.operation}`, {
                ...this.meta,
                duration: `${duration}ms`,
            });
        }
    }
}
exports.PerformanceLogger = PerformanceLogger;
