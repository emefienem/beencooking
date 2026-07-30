export interface UploadResult {
    url: string;
    key: string;
}
export declare class StorageService {
    static upload(buffer: Buffer, filename: string, mimeType: string, folder: "identity" | "proof_of_address" | "business_registration"): Promise<UploadResult>;
}
