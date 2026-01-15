"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyticsQuerySchema = exports.transactionQuerySchema = void 0;
// backend/services/analytics/src/analytics.schema.ts
const zod_1 = require("zod");
exports.transactionQuerySchema = zod_1.z.object({
    limit: zod_1.z
        .string()
        .transform((val) => parseInt(val))
        .pipe(zod_1.z.number().min(1).max(100))
        .optional(),
    offset: zod_1.z
        .string()
        .transform((val) => parseInt(val))
        .pipe(zod_1.z.number().min(0))
        .optional(),
    status: zod_1.z
        .enum(["PENDING", "PROCESSING", "COMPLETED", "FAILED", "REFUNDED"])
        .optional(),
    startDate: zod_1.z.string().datetime().optional(),
    endDate: zod_1.z.string().datetime().optional(),
});
exports.analyticsQuerySchema = zod_1.z.object({
    days: zod_1.z
        .string()
        .transform((val) => parseInt(val))
        .pipe(zod_1.z.number().min(1).max(365))
        .default(30),
});
