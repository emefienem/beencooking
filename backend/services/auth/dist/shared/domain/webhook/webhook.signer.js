"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookSigner = void 0;
// backend/services/webhook/src/webhook.signer.ts
const crypto_1 = __importDefault(require("crypto"));
class WebhookSigner {
    static sign(payload, secret, timestamp) {
        return crypto_1.default
            .createHmac("sha256", secret)
            .update(`${timestamp}.${payload}`)
            .digest("hex");
    }
    // static verify(
    //   payload: string,
    //   timestamp: number,
    //   signature: string,
    //   secret: string
    // ): boolean {
    //   const expected = this.sign(payload, secret, timestamp);
    //   try {
    //     return crypto.timingSafeEqual(
    //       Buffer.from(signature),
    //       Buffer.from(expected)
    //     );
    //   } catch {
    //     return false;
    //   }
    // }
    static verify(payload, timestamp, signature, secret, tolerance = 300 // 5 minutes
    ) {
        try {
            if (!payload || !signature || !secret || !timestamp) {
                return false;
            }
            const now = Math.floor(Date.now() / 1000);
            if (Math.abs(now - timestamp) > tolerance) {
                return false; // replay attack
            }
            const expected = WebhookSigner.sign(payload, secret, timestamp);
            return crypto_1.default.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
        }
        catch {
            return false;
        }
    }
}
exports.WebhookSigner = WebhookSigner;
