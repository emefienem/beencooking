// backend/services/payment/src/utils/helper.ts
import { Request } from "express";
import crypto from "crypto";

export function getDeviceFingerprintFromHeaders(req: Request): string {
  // Create a fingerprint from various request headers
  const headers = req.headers;
  const userAgent = headers["user-agent"] || "";
  const accept = headers["accept"] || "";
  const acceptLanguage = headers["accept-language"] || "";
  const acceptEncoding = headers["accept-encoding"] || "";

  // Combine these to create a basic fingerprint
  const fingerprintString = `${userAgent || ""}|${accept || ""}|${
    acceptLanguage || ""
  }|${acceptEncoding || ""}`;

  return crypto.createHash("sha256").update(fingerprintString).digest("hex");
}
