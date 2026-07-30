import { ShardRouter } from "@shared/database/shard-router";
import { NormalizedKYCSubmission } from "../dto/kyc.dto";
export declare class KYCService {
    private shardRouter;
    constructor(shardRouter: ShardRouter);
    private findUnownedUrls;
    private extractDocumentUrls;
    submit(userId: string, merchantId: string, data: NormalizedKYCSubmission): Promise<{
        success: boolean;
        message: string;
    }>;
    getKYCStatus(userId: string, merchantId: string): Promise<{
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
    resubmitKYC(userId: string, merchantId: string, data: NormalizedKYCSubmission): Promise<{
        success: boolean;
        message: string;
    }>;
}
export default KYCService;
