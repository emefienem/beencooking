// backend/shared/src/logger/logger.ts
import winston from "winston";
import DailyRotateFile from "winston-daily-rotate-file";
import { Request, Response, NextFunction } from "express";
import { sanitizeCardData } from "../middleware/security.middleware";
import { AuditService } from "./audit";
import { ApiKeyEnvironment } from "@shared/generated/prisma";
import { ShardRouter } from "@shared/database/shard-router";

/* ==================== LOGGER CONFIGURATION ==================== */
let _shardRouter: ShardRouter | null = null;
let _auditService: AuditService | null = null;

export function getShardRouter() {
  if (!_shardRouter) _shardRouter = new ShardRouter();
  return _shardRouter;
}

export function getAuditService() {
  if (!_auditService) _auditService = new AuditService(getShardRouter());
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

winston.addColors(logColors);

// custom format for development
// const devFormat = winston.format.combine(
//   winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
//   winston.format.colorize({ all: true }),
//   winston.format.printf(
//     (info) => `${info.timestamp} [${info.level}]: ${info.message}`,
//   ),
// );
const devFormat = winston.format.combine(
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.colorize({ all: true }),
  winston.format.printf((info) => {
    const { timestamp, level, message, ...meta } = info;
    // strip winston's internal symbols/fields, keep only what we actually passed
    const cleanMeta = Object.keys(meta).filter((k) => !k.startsWith("Symbol("));
    const metaStr = cleanMeta.length
      ? " " +
        JSON.stringify(
          cleanMeta.reduce((acc, k) => ({ ...acc, [k]: meta[k] }), {}),
        )
      : "";
    return `${timestamp} [${level}]: ${message}${metaStr}`;
  }),
);

// custom format for production (JSON)
const prodFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json(),
);

// determine log level based on environment
const level = () => {
  const env = process.env.NODE_ENV || "development";
  return env === "development" ? "debug" : "info";
};

/* ==================== TRANSPORTS ==================== */
const transports: winston.transport[] = [
  // console transport
  new winston.transports.Console({
    format: process.env.NODE_ENV === "production" ? prodFormat : devFormat,
  }),
];

// file transport for errors (always enabled)
transports.push(
  new DailyRotateFile({
    filename: "logs/error-%DATE%.log",
    datePattern: "YYYY-MM-DD",
    level: "error",
    maxSize: "20m",
    maxFiles: "14d", // keep logs for 14 days
    format: prodFormat,
  }),
);

// file transport for all logs (production only)
if (process.env.NODE_ENV === "production") {
  transports.push(
    new DailyRotateFile({
      filename: "logs/combined-%DATE%.log",
      datePattern: "YYYY-MM-DD",
      maxSize: "20m",
      maxFiles: "14d",
      format: prodFormat,
    }),
  );

  // deparate file for HTTP requests
  transports.push(
    new DailyRotateFile({
      filename: "logs/http-%DATE%.log",
      datePattern: "YYYY-MM-DD",
      level: "http",
      maxSize: "20m",
      maxFiles: "7d",
      format: prodFormat,
    }),
  );
}

/** ==================== CREATE LOGGER ==================== */
export const logger = winston.createLogger({
  level: level(),
  levels: logLevels,
  transports,
});

/* ==================== STRUCTURED LOGGING HELPERS ==================== */
export class Logger {
  // info log
  static info(message: string, meta?: Record<string, any>) {
    logger.info(message, this.sanitizeMeta(meta));
  }

  // error log
  static error(
    message: string,
    error?: Error | unknown,
    meta?: Record<string, any>,
  ) {
    const errorMeta =
      error instanceof Error
        ? {
            error: {
              message: error.message,
              stack: error.stack,
              name: error.name,
            },
          }
        : { error };

    logger.error(message, {
      ...this.sanitizeMeta(meta),
      ...errorMeta,
    });
  }

  // warning log
  static warn(message: string, meta?: Record<string, any>) {
    logger.warn(message, this.sanitizeMeta(meta));
  }

  // HTTP log
  static http(message: string, meta?: Record<string, any>) {
    logger.http(message, this.sanitizeMeta(meta));
  }

  // debug log
  static debug(message: string, meta?: Record<string, any>) {
    logger.debug(message, this.sanitizeMeta(meta));
  }

  // payment-specific log (always sanitizes card data)
  static payment(event: string, meta: Record<string, any>) {
    logger.info(`[PAYMENT] ${event}`, {
      ...this.sanitizeMeta(meta),
      type: "payment_event",
    });
  }

  // security event log
  static security(event: string, meta?: Record<string, any>) {
    logger.warn(`[SECURITY] ${event}`, {
      ...this.sanitizeMeta(meta),
      type: "security_event",
    });
  }

  // audit log (for compliance)
  static audit(action: string, meta?: Record<string, any>) {
    logger.info(`[AUDIT] ${action}`, {
      ...this.sanitizeMeta(meta),
      type: "audit_event",
      timestamp: new Date().toISOString(),
    });
  }

  // sanitize sensitive data from logs
  private static sanitizeMeta(meta?: Record<string, any>): Record<string, any> {
    if (!meta) return {};
    return sanitizeCardData(meta);
  }
}

/** ==================== HTTP REQUEST LOGGING MIDDLEWARE ==================== */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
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

    logger.log(level, "Request completed", {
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
export function errorLogger(
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction,
) {
  Logger.error("Unhandled error", error, {
    method: req.method,
    url: req.url,
    ip: req.ip,
    requestId: req.headers["x-request-id"],
    body: req.body,
    query: req.query,
  });

  // don't expose internal errors to client
  const statusCode = (error as any).statusCode || 500;
  res.status(statusCode).json({
    error:
      process.env.NODE_ENV === "production"
        ? "Internal server error"
        : error.message,
    requestId: req.headers["x-request-id"],
  });
}

/** ==================== PAYMENT LOGGING HELPERS ==================== */
export const PaymentLogger = {
  intentCreated(merchantId: string, intentId: string, amount: number) {
    Logger.payment("Payment intent created", {
      merchantId,
      intentId,
      amount,
    });
  },

  paymentProcessing(intentId: string, paymentMethod: string) {
    Logger.payment("Payment processing started", {
      intentId,
      paymentMethod,
    });
  },

  paymentCompleted(intentId: string, transactionId: string, amount: number) {
    Logger.payment("Payment completed", {
      intentId,
      transactionId,
      amount,
    });
  },

  paymentFailed(intentId: string, reason: string) {
    Logger.payment("Payment failed", {
      intentId,
      reason,
    });
  },

  refundCreated(transactionId: string, amount: number, reason: string) {
    Logger.payment("Refund created", {
      transactionId,
      amount,
      reason,
    });
  },
};

/** ==================== SECURITY LOGGING HELPERS ==================== */
export const SecurityLogger = {
  systemEvent(action: string, meta: Record<string, any>) {
    Logger.security(action, { ...meta });
  },
  loginAttempt(email: string, success: boolean, ip?: string) {
    Logger.security(`Login ${success ? "successful" : "failed"}`, {
      email,
      success,
      ip,
    });
  },

  twoFactorEnabled(userId: string) {
    Logger.audit("2FA enabled", { userId });
  },

  twoFactorDisabled(userId: string) {
    Logger.audit("2FA disabled", { userId });
  },

  apiKeyCreated(merchantId: string, environment: ApiKeyEnvironment) {
    Logger.audit("API key created", { merchantId, environment });
  },

  apiKeyRevoked(merchantId: string, environment?: string) {
    Logger.audit("API key revoked", { merchantId, environment });
  },

  suspiciousActivity(reason: string, meta?: Record<string, any>) {
    Logger.security("Suspicious activity detected", {
      reason,
      ...meta,
    });
  },

  rateLimitExceeded(ip: string, endpoint: string) {
    Logger.security("Rate limit exceeded", {
      ip,
      endpoint,
    });
  },

  unauthorizedAccess(ip: string, endpoint: string) {
    Logger.security("Unauthorized access attempt", {
      ip,
      endpoint,
    });
  },
};

/** ==================== AUDIT LOGGING HELPERS ==================== */
export const AuditLogger = {
  audit(action: string, meta: Record<string, any>) {
    const {
      actor,
      actorType,
      merchantId,
      userId,
      environment,
      resource,
      resourceId,
      ipAddress,
      userAgent,
      ...metadata
    } = meta;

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
export class PerformanceLogger {
  private startTime: number;
  private operation: string;
  private meta: Record<string, any>;

  constructor(operation: string, meta?: Record<string, any>) {
    this.startTime = Date.now();
    this.operation = operation;
    this.meta = meta || {};
  }

  end(additionalMeta?: Record<string, any>) {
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
