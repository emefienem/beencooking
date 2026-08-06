"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDeviceFingerprintFromHeaders = getDeviceFingerprintFromHeaders;
exports.inferDeviceType = inferDeviceType;
exports.extractDeviceName = extractDeviceName;
const crypto_1 = __importDefault(require("crypto"));
const UAParser = __importStar(require("ua-parser-js"));
function getDeviceFingerprintFromHeaders(req) {
    // create a fingerprint from various request headers
    const headers = req.headers;
    const userAgent = headers["user-agent"] || "";
    const accept = headers["accept"] || "";
    const acceptLanguage = headers["accept-language"] || "";
    const acceptEncoding = headers["accept-encoding"] || "";
    // combine these to create a basic fingerprint
    const fingerprintString = `${userAgent || ""}|${accept || ""}|${acceptLanguage || ""}|${acceptEncoding || ""}`;
    return crypto_1.default.createHash("sha256").update(fingerprintString).digest("hex");
}
function inferDeviceType(userAgent) {
    if (!userAgent)
        return "unknown";
    const ua = userAgent.toLowerCase();
    if (ua.includes("mobile") ||
        ua.includes("android") ||
        ua.includes("iphone")) {
        return "mobile";
    }
    else if (ua.includes("tablet") || ua.includes("ipad")) {
        return "tablet";
    }
    return "desktop";
}
function extractDeviceName(userAgent) {
    if (!userAgent) {
        return { deviceName: "Unknown Device" };
    }
    const parser = new UAParser.UAParser(userAgent);
    const device = parser.getDevice();
    const os = parser.getOS();
    const browser = parser.getBrowser();
    return {
        deviceName: device.model ||
            (os.name ? `${os.name} (${browser.name ?? "Browser"})` : browser.name) ||
            "Unknown Device",
    };
}
