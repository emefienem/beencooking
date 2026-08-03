import { z } from "zod";
export declare const createPaymentIntentSchema: z.ZodObject<{
    amount: z.ZodNumber;
    currency: z.ZodDefault<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    customerId: z.ZodOptional<z.ZodString>;
    metadata: z.ZodOptional<z.ZodAny>;
}, z.core.$strip>;
export declare const processPaymentSchema: z.ZodObject<{
    paymentIntentId: z.ZodString;
    paymentMethod: z.ZodEnum<{
        CARD: "CARD";
        BANK_TRANSFER: "BANK_TRANSFER";
        WALLET: "WALLET";
    }>;
    cardToken: z.ZodOptional<z.ZodString>;
    cardLast4: z.ZodOptional<z.ZodString>;
    cardBrand: z.ZodOptional<z.ZodEnum<{
        Visa: "Visa";
        Mastercard: "Mastercard";
        Verve: "Verve";
        Amex: "Amex";
        Discover: "Discover";
    }>>;
}, z.core.$strip>;
export declare const updateMerchantSchema: z.ZodObject<{
    businessName: z.ZodOptional<z.ZodString>;
    businessType: z.ZodOptional<z.ZodString>;
    webhookUrl: z.ZodOptional<z.ZodString>;
    autoWithdraw: z.ZodOptional<z.ZodBoolean>;
    withdrawThreshold: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export declare const transactionQuerySchema: z.ZodObject<{
    limit: z.ZodOptional<z.ZodPipe<z.ZodPipe<z.ZodString, z.ZodTransform<number, string>>, z.ZodNumber>>;
    offset: z.ZodOptional<z.ZodPipe<z.ZodPipe<z.ZodString, z.ZodTransform<number, string>>, z.ZodNumber>>;
    status: z.ZodOptional<z.ZodEnum<{
        PROCESSING: "PROCESSING";
        FAILED: "FAILED";
        REFUNDED: "REFUNDED";
        PENDING: "PENDING";
        COMPLETED: "COMPLETED";
    }>>;
    startDate: z.ZodOptional<z.ZodString>;
    endDate: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const analyticsQuerySchema: z.ZodObject<{
    days: z.ZodDefault<z.ZodPipe<z.ZodPipe<z.ZodString, z.ZodTransform<number, string>>, z.ZodNumber>>;
}, z.core.$strip>;
