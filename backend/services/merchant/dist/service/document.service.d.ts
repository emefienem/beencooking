import { ShardRouter } from "@shared/database/shard-router";
export declare class DocumentService {
    private shardRouter;
    constructor(shardRouter: ShardRouter);
    recordUpload(userId: string, merchantId: string, url: string, purpose: "identity" | "proof_of_address" | "business_registration"): Promise<{
        id: string;
        merchantId: string;
        url: string;
        purpose: string;
        uploadedAt: Date;
    }>;
}
