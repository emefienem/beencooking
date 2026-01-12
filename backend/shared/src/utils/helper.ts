import { Request } from "express";
import crypto from "crypto";
import * as UAParser from "ua-parser-js";

export function getDeviceFingerprintFromHeaders(req: Request): string {
  // create a fingerprint from various request headers
  const headers = req.headers;
  const userAgent = headers["user-agent"] || "";
  const accept = headers["accept"] || "";
  const acceptLanguage = headers["accept-language"] || "";
  const acceptEncoding = headers["accept-encoding"] || "";

  // combine these to create a basic fingerprint
  const fingerprintString = `${userAgent || ""}|${accept || ""}|${
    acceptLanguage || ""
  }|${acceptEncoding || ""}`;

  return crypto.createHash("sha256").update(fingerprintString).digest("hex");
}

export function inferDeviceType(userAgent?: string): string {
  if (!userAgent) return "unknown";

  const ua = userAgent.toLowerCase();
  if (
    ua.includes("mobile") ||
    ua.includes("android") ||
    ua.includes("iphone")
  ) {
    return "mobile";
  } else if (ua.includes("tablet") || ua.includes("ipad")) {
    return "tablet";
  }
  return "desktop";
}

export function extractDeviceName(userAgent?: string) {
  if (!userAgent) {
    return { deviceName: "Unknown Device" };
  }

  const parser = new UAParser.UAParser(userAgent);

  const device = parser.getDevice();
  const os = parser.getOS();
  const browser = parser.getBrowser();

  return {
    deviceName:
      device.model ||
      (os.name ? `${os.name} (${browser.name ?? "Browser"})` : browser.name) ||
      "Unknown Device",
  };
}
