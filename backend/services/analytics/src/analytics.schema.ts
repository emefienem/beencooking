// backend/services/analytics/src/analytics.schema.ts
import { z } from "zod";

export const transactionQuerySchema = z.object({
  limit: z
    .string()
    .transform((val) => parseInt(val))
    .pipe(z.number().min(1).max(100))
    .optional(),

  offset: z
    .string()
    .transform((val) => parseInt(val))
    .pipe(z.number().min(0))
    .optional(),

  status: z
    .enum(["PENDING", "PROCESSING", "COMPLETED", "FAILED", "REFUNDED"])
    .optional(),

  startDate: z.string().datetime().optional(),

  endDate: z.string().datetime().optional(),
});

export const analyticsQuerySchema = z.object({
  days: z
    .string()
    .transform((val) => parseInt(val))
    .pipe(z.number().min(1).max(365))
    .default(30),
});
