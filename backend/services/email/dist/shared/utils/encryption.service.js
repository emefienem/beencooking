"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EncryptionService = void 0;
// backend/shared/src/utils/encryption.service.ts
const crypto_1 = __importDefault(require("crypto"));
class EncryptionService {
    // encrypt sensitive data
    static encrypt(data) {
        const iv = crypto_1.default.randomBytes(16);
        const cipher = crypto_1.default.createCipheriv(this.ALGORITHM, this.KEY, iv);
        let encrypted = cipher.update(data, "utf8", "hex");
        encrypted += cipher.final("hex");
        const authTag = cipher.getAuthTag();
        // return: iv:authTag:encryptedData
        return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
    }
    // decrypt sensitive data
    static decrypt(encryptedData) {
        const [ivHex, authTagHex, encrypted] = encryptedData.split(":");
        const iv = Buffer.from(ivHex, "hex");
        const authTag = Buffer.from(authTagHex, "hex");
        const decipher = crypto_1.default.createDecipheriv(this.ALGORITHM, this.KEY, iv);
        decipher.setAuthTag(authTag);
        let decrypted = decipher.update(encrypted, "hex", "utf8");
        decrypted += decipher.final("utf8");
        return decrypted;
    }
    // hash data (one-way, for comparison)
    static hash(data) {
        return crypto_1.default.createHash("sha256").update(data).digest("hex");
    }
}
exports.EncryptionService = EncryptionService;
EncryptionService.ALGORITHM = "aes-256-gcm";
EncryptionService.KEY = Buffer.from(process.env.ENCRYPTION_KEY || crypto_1.default.randomBytes(32).toString("hex"), "hex");
