import cloudinary from "@shared/utils/cloudinary";

export interface UploadResult {
  url: string;
  key: string;
}

export class StorageService {
  static async upload(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    folder: "identity" | "proof_of_address" | "business_registration",
  ): Promise<UploadResult> {
    const base64 = buffer.toString("base64");

    const result = await cloudinary.uploader.upload(
      `data:${mimeType};base64,${base64}`,
      {
        folder: `kyc/${folder}`,
        resource_type: "auto",
        use_filename: true,
        unique_filename: true,
        overwrite: false,
      },
    );

    return {
      url: result.secure_url,
      key: result.public_id,
    };
  }
}
