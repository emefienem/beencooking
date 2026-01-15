export declare class KYCService {
    private static shardRouter;
    static submit(userId: string, merchantId: string, data: any): Promise<{
        success: boolean;
        message: string;
    }>;
    static approve(adminId: string, merchantId: string, limitedLive?: boolean): Promise<{
        success: boolean;
        message: string;
        mode: string;
    }>;
    static reject(adminId: string, merchantId: string, reason: string): Promise<{
        success: boolean;
        message: string;
    }>;
    static getKYCStatus(userId: string, merchantId: string): Promise<{
        kycStatus: import("@shared/generated/prisma").$Enums.KYCStatus;
        isVerified: boolean;
        verifiedAt: Date | null;
        environment: string;
        submission: {
            id: string;
            status: import("@shared/generated/prisma").$Enums.KYCSubmissionStatus;
            submittedAt: Date;
            reviewedAt: Date | null;
            reviewNotes: string | null;
        } | null;
    }>;
    static resubmitKYC(userId: string, merchantId: string, kycData: any): Promise<{
        success: boolean;
        message: string;
    }>;
}
export default KYCService;
