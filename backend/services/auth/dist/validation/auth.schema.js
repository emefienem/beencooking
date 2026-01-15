"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.refreshTokenSchema = exports.twoFactorSchema = exports.loginSchema = exports.registerSchema = void 0;
// backend/services/auth/src/validation/auth.schema.ts
const zod_1 = require("zod");
const prisma_1 = require("@shared/generated/prisma");
exports.registerSchema = zod_1.z
    .object({
    email: zod_1.z.string().email("Invalid email format").max(255, "Email too long"),
    password: zod_1.z
        .string()
        .min(8, "Password must be at least 8 characters")
        .max(128, "Password too long")
        .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
        .regex(/[a-z]/, "Password must contain at least one lowercase letter")
        .regex(/[0-9]/, "Password must contain at least one number")
        .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character"),
    role: zod_1.z.enum(["CUSTOMER", "MERCHANT"], {
        message: "Role must be CUSTOMER or MERCHANT",
    }),
    country: zod_1.z.nativeEnum(prisma_1.SupportedCountry, {
        message: "Invalid country selection",
    }),
    businessName: zod_1.z
        .string()
        .min(2, "Business name too short")
        .max(255, "Business name too long")
        .optional(),
    businessType: zod_1.z.string().max(100).optional(),
    firstName: zod_1.z.string().min(2).max(100).optional(),
    lastName: zod_1.z.string().min(2).max(100).optional(),
})
    .refine((data) => {
    if (data.role === "MERCHANT") {
        return !!data.businessName;
    }
    return true;
}, {
    message: "Business name is required for merchants",
    path: ["businessName"],
})
    .refine((data) => {
    if (data.role === "CUSTOMER") {
        return !!(data.firstName && data.lastName);
    }
    return true;
}, {
    message: "First name and last name are required for customers",
    path: ["firstName", "lastName"],
});
exports.loginSchema = zod_1.z.object({
    email: zod_1.z.string().email("Invalid email"),
    password: zod_1.z.string().min(1, "Password required"),
    twoFactorCode: zod_1.z
        .string()
        .regex(/^\d{6}$/, "Invalid 2FA code format")
        .optional(),
});
exports.twoFactorSchema = zod_1.z.object({
    token: zod_1.z.string().regex(/^\d{6}$/, "2FA code must be 6 digits"),
});
exports.refreshTokenSchema = zod_1.z.object({
    refreshToken: zod_1.z.string().min(40, "Invalid refresh token"),
});
