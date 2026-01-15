"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyticsQuerySchema = exports.transactionQuerySchema = exports.updateMerchantSchema = exports.processPaymentSchema = exports.createPaymentIntentSchema = void 0;
// backend/services/payment/src/validation/payment.schema.ts
const zod_1 = require("zod");
exports.createPaymentIntentSchema = zod_1.z.object({
    amount: zod_1.z
        .number()
        .positive("Amount must be positive")
        .multipleOf(0.01, "Amount must have at most 2 decimal places "),
    currency: zod_1.z
        .string()
        .length(3, "Currency code must be 3 characters")
        .toUpperCase()
        .default("USD"),
    description: zod_1.z.string().max(500, "Description too long").optional(),
    customerId: zod_1.z.string().uuid("Invalid customer ID").optional(),
    metadata: zod_1.z.any().optional(),
});
// export const processPaymentSchema = z
//   .object({
//     paymentIntentId: z.string().uuid("Invalid payment intent ID"),
//     paymentMethod: z.enum(["CARD", "BANK_TRANSFER", "WALLET"], {
//       message: "Invalid payment method",
//     }),
//     // card details (if payment method is CARD)
//     // cardNumber: z
//     //   .string()
//     //   .regex(/^\d{13,19}$/, "Invalid card number")
//     //   .optional(),
//     cardToken: z.string().optional(),
//     cardLast4: z
//       .string()
//       .regex(/^\d{4}$/, "Invalid card last 4 digits")
//       .optional(),
//     cardBrand: z
//       .enum(["Visa", "Mastercard", "Verve", "Amex", "Discover"], {
//         message: "Invalid card brand",
//       })
//       .optional(),
//     cardExpiry: z
//       .string()
//       .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, "Invalid expiry format (MM/YY)")
//       .optional(),
//     cvv: z
//       .string()
//       .regex(/^\d{3,4}$/, "Invalid CVV")
//       .optional(),
//     // billing details
//     billingEmail: z.string().email("Invalid billing email").optional(),
//     billingAddress: z
//       .object({
//         line1: z.string().max(255),
//         line2: z.string().max(255).optional(),
//         city: z.string().max(100),
//         state: z.string().max(100).optional(),
//         postalCode: z.string().max(20),
//         country: z.string().length(2, "Country code must be 2 characters"),
//       })
//       .optional(),
//   })
//   .refine(
//     (data) => {
//       if (data.paymentMethod === "CARD") {
//         return data.cardToken && data.cardExpiry && data.cvv;
//       }
//       return true;
//     },
//     {
//       message: "Card token data required for card payments",
//       path: ["cardToken"],
//     }
//   );
exports.processPaymentSchema = zod_1.z
    .object({
    paymentIntentId: zod_1.z.string().uuid("Invalid payment intent ID"),
    paymentMethod: zod_1.z.enum(["CARD", "BANK_TRANSFER", "WALLET"], {
        message: "Invalid payment method",
    }),
    cardToken: zod_1.z.string().optional(),
    cardLast4: zod_1.z.string().length(4).optional(),
    cardBrand: zod_1.z
        .enum(["Visa", "Mastercard", "Verve", "Amex", "Discover"])
        .optional(),
})
    .superRefine((data, ctx) => {
    if (data.paymentMethod === "CARD") {
        if (!data.cardToken) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["cardToken"],
                message: "Card token required for card payments",
            });
        }
        if (!data.cardLast4) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["cardLast4"],
                message: "Card last4 required for card payments",
            });
        }
        if (!data.cardBrand) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["cardBrand"],
                message: "Card brand required for card payments",
            });
        }
    }
});
exports.updateMerchantSchema = zod_1.z.object({
    businessName: zod_1.z.string().min(2).max(255).optional(),
    businessType: zod_1.z.string().max(100).optional(),
    webhookUrl: zod_1.z.string().url("Invalid webhook URL").optional(),
    autoWithdraw: zod_1.z.boolean().optional(),
    withdrawThreshold: zod_1.z.number().positive().max(999999.99).optional(),
});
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
