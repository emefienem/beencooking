// backend/services/webhook/src/webhook.signer.ts
import crypto from "crypto";

export class WebhookSigner {
  static sign(payload: string, secret: string, timestamp: number): string {
    return crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${payload}`)
      .digest("hex");
  }

  static verify(
    payload: string,
    timestamp: number,
    signature: string,
    secret: string
  ): boolean {
    const expected = this.sign(payload, secret, timestamp);

    try {
      return crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expected)
      );
    } catch {
      return false;
    }
  }
}
