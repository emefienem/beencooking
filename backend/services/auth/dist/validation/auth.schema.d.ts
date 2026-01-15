import { z } from "zod";
export declare const registerSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
    role: z.ZodEnum<{
        MERCHANT: "MERCHANT";
        CUSTOMER: "CUSTOMER";
    }>;
    country: z.ZodEnum<{
        DE: "DE";
        FR: "FR";
        IT: "IT";
        ES: "ES";
        NL: "NL";
        BE: "BE";
        AT: "AT";
        IE: "IE";
        PT: "PT";
        NG: "NG";
        KE: "KE";
        GH: "GH";
        ZA: "ZA";
        EG: "EG";
    }>;
    businessName: z.ZodOptional<z.ZodString>;
    businessType: z.ZodOptional<z.ZodString>;
    firstName: z.ZodOptional<z.ZodString>;
    lastName: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const loginSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
    twoFactorCode: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const twoFactorSchema: z.ZodObject<{
    token: z.ZodString;
}, z.core.$strip>;
export declare const refreshTokenSchema: z.ZodObject<{
    refreshToken: z.ZodString;
}, z.core.$strip>;
