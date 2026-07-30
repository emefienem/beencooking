export interface KYCDocumentBundle {
    identityDocument: string;
    proofOfAddress: string;
    businessRegistrationCertificate: string;
}
export interface KYCBankAccount {
    accountHolderName: string;
    accountNumber: string;
    bankName: string;
}
export interface KYCBusinessAddress {
    line1: string;
    line2?: string;
    city: string;
    state?: string;
    postalCode: string;
    country: string;
}
export interface SubmitKYCInput {
    businessRegistrationNumber: string;
    businessType: string;
    businessAddress: KYCBusinessAddress;
    ownerFirstName: string;
    ownerLastName: string;
    ownerEmail: string;
    ownerPhone: string;
    ownerDateOfBirth: string;
    ownerIdNumber: string;
    documents: KYCDocumentBundle;
    bankAccount: KYCBankAccount;
    website?: string;
    monthlyVolume?: number;
    averageTransactionSize?: number;
    businessDescription: string;
}
/** Shape actually handed to Prisma — JSON fields pre-stringified to match schema */
export interface NormalizedKYCSubmission {
    businessRegistrationNumber: string;
    businessType: string;
    businessAddress: string;
    ownerFirstName: string;
    ownerLastName: string;
    ownerEmail: string;
    ownerPhone: string;
    ownerDateOfBirth: Date;
    ownerIdNumber: string;
    documents: string;
    bankAccount: string;
    website?: string;
    monthlyVolume?: number;
    averageTransactionSize?: number;
    businessDescription: string;
}
export declare class KYCValidationError extends Error {
    errors: string[];
    constructor(errors: string[]);
}
export declare function validateAndNormalizeKYCSubmission(body: any): NormalizedKYCSubmission;
