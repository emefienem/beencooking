"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.helmetConfig = exports.corsOptions = void 0;
exports.maskCardNumber = maskCardNumber;
exports.validateCardNumber = validateCardNumber;
exports.sanitizeCardData = sanitizeCardData;
exports.preventCardLogging = preventCardLogging;
exports.requestTracing = requestTracing;
const helmet_1 = __importDefault(require("helmet"));
const crypto_1 = __importDefault(require("crypto"));
const logger_1 = require("../logger/logger");
// ==================== CORS CONFIGURATION ====================
const whitelist = [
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
    whitelist.push(...process.env.ALLOWED_ORIGINS.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean));
}
exports.corsOptions = {
    origin: (origin, callback) => {
        // allow requests with no origin (mobile apps, Postman, etc.)
        if (!origin)
            return callback(null, true);
        if (whitelist.indexOf(origin) !== -1) {
            callback(null, true);
        }
        else {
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
exports.helmetConfig = (0, helmet_1.default)({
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
function maskCardNumber(cardNumber) {
    if (!cardNumber || cardNumber.length < 4)
        return "****";
    return `****${cardNumber.slice(-4)}`;
}
// validate card number format (basic Luhn algorithm)
function validateCardNumber(cardNumber) {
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
function sanitizeCardData(data) {
    const sanitized = { ...data };
    const sensitiveFields = ["cardNumber", "card_number", "cvv", "expiryDate"];
    const redact = (obj) => {
        for (const key in obj) {
            if (sensitiveFields.includes(key)) {
                obj[key] = "[REDACTED]";
            }
            else if (typeof obj[key] === "object" && obj[key] !== null) {
                redact(obj[key]);
            }
        }
    };
    redact(sanitized);
    return sanitized;
}
// middleware to prevent card data from being logged
function preventCardLogging(req, res, next) {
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
function requestTracing(req, res, next) {
    const correlationId = typeof req.headers["x-correlation-id"] === "string"
        ? req.headers["x-correlation-id"]
        : crypto_1.default.randomUUID();
    const requestId = typeof req.headers["x-request-id"] === "string"
        ? req.headers["x-request-id"]
        : crypto_1.default.randomUUID();
    req.correlationId = correlationId;
    req.requestId = requestId;
    res.setHeader("X-Correlation-ID", correlationId);
    res.setHeader("X-Request-ID", requestId);
    const start = Date.now();
    res.on("finish", () => {
        logger_1.Logger.info("Request completed", {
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
