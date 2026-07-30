// types/kyc.ts
export type KYCStatus =
  | "NOT_STARTED"
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "REVOKED";

export interface KYCBusinessAddress {
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postalCode: string;
  country: string;
}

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

export interface KYCStatusResponse {
  kycStatus: KYCStatus;
  isVerified: boolean;
  verifiedAt: string | null;
  environment: "TEST" | "LIVE";
  submission: {
    id: string;
    status: string;
    submittedAt: string;
    reviewedAt: string | null;
    reviewNotes: string | null;
  } | null;
}
export interface KYCQueueItem {
  merchantId: string;
  businessName: string;
  businessCountry: string;
  submissionId: string | null;
  submittedAt: string;
}

export interface KYCQueueResponse {
  requests: KYCQueueItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface KYCSubmissionDetails {
  merchantId: string;
  businessName: string;
  businessCountry: string;
  kycStatus: KYCStatus;
  submission: {
    id: string;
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
    bankAccount: {
      accountHolderName: string;
      bankName: string;
      accountNumberMasked?: string;
    };
    website?: string;
    monthlyVolume?: number;
    averageTransactionSize?: number;
    businessDescription: string;
    status: string;
    submittedAt: string;
    reviewedAt: string | null;
    reviewedBy: string | null;
    reviewNotes: string | null;
  };
}
