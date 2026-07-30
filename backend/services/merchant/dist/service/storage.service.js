"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StorageService = void 0;
const cloudinary_1 = __importDefault(require("@shared/utils/cloudinary"));
class StorageService {
    static async upload(buffer, filename, mimeType, folder) {
        const base64 = buffer.toString("base64");
        const result = await cloudinary_1.default.uploader.upload(`data:${mimeType};base64,${base64}`, {
            folder: `kyc/${folder}`,
            resource_type: "auto",
            use_filename: true,
            unique_filename: true,
            overwrite: false,
        });
        return {
            url: result.secure_url,
            key: result.public_id,
        };
    }
}
exports.StorageService = StorageService;
