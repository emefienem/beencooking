// backend/services/auth/src/validation/auth.schema.ts
import { z } from "zod";
import { SupportedCountry } from "@shared/generated/prisma";
export const registerSchema = z
  .object({
    email: z.string().email("Invalid email format").max(255, "Email too long"),

    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password too long")
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
      .regex(/[a-z]/, "Password must contain at least one lowercase letter")
      .regex(/[0-9]/, "Password must contain at least one number")
      .regex(
        /[^A-Za-z0-9]/,
        "Password must contain at least one special character"
      ),

    role: z.enum(["CUSTOMER", "MERCHANT"], {
      message: "Role must be CUSTOMER or MERCHANT",
    }),

    country: z.nativeEnum(SupportedCountry, {
      message: "Invalid country selection",
    }),

    businessName: z
      .string()
      .min(2, "Business name too short")
      .max(255, "Business name too long")
      .optional(),

    businessType: z.string().max(100).optional(),
    firstName: z.string().min(2).max(100).optional(),
    lastName: z.string().min(2).max(100).optional(),
  })
  .refine(
    (data) => {
      if (data.role === "MERCHANT") {
        return !!data.businessName;
      }
      return true;
    },
    {
      message: "Business name is required for merchants",
      path: ["businessName"],
    }
  )
  .refine(
    (data) => {
      if (data.role === "CUSTOMER") {
        return !!(data.firstName && data.lastName);
      }
      return true;
    },
    {
      message: "First name and last name are required for customers",
      path: ["firstName", "lastName"],
    }
  );

export const loginSchema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(1, "Password required"),
  twoFactorCode: z
    .string()
    .regex(/^\d{6}$/, "Invalid 2FA code format")
    .optional(),
});

export const twoFactorSchema = z.object({
  token: z.string().regex(/^\d{6}$/, "2FA code must be 6 digits"),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(40, "Invalid refresh token"),
});
