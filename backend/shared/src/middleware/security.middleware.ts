// backend/shared/src/middleware/security.middleware.ts
import { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import crypto from "crypto";
import { CorsOptions } from "cors";
import { Logger } from "../logger/logger";

// ==================== CORS CONFIGURATION ====================

const whitelist: Array<string> = [
  "http://localhost:5173",
  "http://localhost:5174",
  "https://ebinum.vercel.app",
  "https://www.ebinumpay.com",
];

// add from environment variable
// if (process.env.ALLOWED_ORIGINS) {
//   whitelist.push(...process.env.ALLOWED_ORIGINS.split(","));
// }
if (process.env.ALLOWED_ORIGINS) {
  whitelist.push(
    ...process.env.ALLOWED_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
}

export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) return callback(null, true);

    if (whitelist.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      console.log("Blocked by CORS:", origin); //
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-API-Key",
    "X-Webhook-Signature",
    "Idempotency-Key",
  ],
  exposedHeaders: [
    "X-RateLimit-Limit",
    "X-RateLimit-Remaining",
    "X-RateLimit-Reset",
    "idempotency-key",
  ],
  maxAge: 86400, // 24 hours
};

// ==================== HELMET SECURITY ====================
export const helmetConfig = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true,
  },
  noSniff: true,
  frameguard: { action: "deny" },
  xssFilter: true,
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
});

// ==================== PCI COMPLIANCE HELPERS ====================
export function maskCardNumber(cardNumber: string): string {
  if (!cardNumber || cardNumber.length < 4) return "****";
  return `****${cardNumber.slice(-4)}`;
}

// validate card number format (basic Luhn algorithm)
export function validateCardNumber(cardNumber: string): boolean {
  const digits = cardNumber.replace(/\D/g, "");

  if (digits.length < 13 || digits.length > 19) {
    return false;
  }

  let sum = 0;
  let isEven = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits[i]);

    if (isEven) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }

    sum += digit;
    isEven = !isEven;
  }

  return sum % 10 === 0;
}
export function sanitizeCardData(data: any): any {
  const sanitized = { ...data };
  const sensitiveFields = ["cardNumber", "card_number", "cvv", "expiryDate"];

  const redact = (obj: any) => {
    for (const key in obj) {
      if (sensitiveFields.includes(key)) {
        obj[key] = "[REDACTED]";
      } else if (typeof obj[key] === "object" && obj[key] !== null) {
        redact(obj[key]);
      }
    }
  };
  redact(sanitized);
  return sanitized;
}

// middleware to prevent card data from being logged
export function preventCardLogging(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (Buffer.isBuffer(req.body)) {
    return next();
  }

  const originalBody = req.body;

  Object.defineProperty(req, "body", {
    get() {
      return sanitizeCardData(originalBody);
    },
    configurable: true,
    enumerable: true,
  });

  next();
}

// ==================== REQUEST ID TRACKING ====================
export function requestTracing(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const correlationId =
    typeof req.headers["x-correlation-id"] === "string"
      ? req.headers["x-correlation-id"]
      : crypto.randomUUID();

  const requestId =
    typeof req.headers["x-request-id"] === "string"
      ? req.headers["x-request-id"]
      : crypto.randomUUID();
  req.correlationId = correlationId;
  req.requestId = requestId;

  res.setHeader("X-Correlation-ID", correlationId);
  res.setHeader("X-Request-ID", requestId);

  const start = Date.now();

  res.on("finish", () => {
    Logger.info("Request completed", {
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      duration: `${Date.now() - start}ms`,
      correlationId,
      requestId,
    });
  });

  next();
}
