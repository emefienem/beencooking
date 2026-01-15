import { Request } from "express";
export declare function getDeviceFingerprintFromHeaders(req: Request): string;
export declare function inferDeviceType(userAgent?: string): string;
export declare function extractDeviceName(userAgent?: string): {
    deviceName: string;
};
//# sourceMappingURL=helper.d.ts.map