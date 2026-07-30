import { ApiKeyEnvironment } from "../../generated/prisma";
export declare class ApiKeyService {
    private static shardRouter;
    private static generate;
    private static hash;
    static generateTestKey(merchantId: string, userId: string): Promise<void>;
    static generateLiveKey(merchantId: string, userId: string): Promise<{
        apiKey: string;
        name: string;
        environment: import("../../generated/prisma").$Enums.ApiKeyEnvironment;
        message: string;
    }>;
    static createUserKey(merchantId: string, userId: string, name: string, environment: ApiKeyEnvironment): Promise<{
        apiKey: string;
        name: string;
        environment: import("../../generated/prisma").$Enums.ApiKeyEnvironment;
        message: string;
    }>;
    private static createKey;
    static verify(apiKey: string): Promise<{
        merchantId: string;
        userId: string;
        email: string;
        businessName: string;
        mode: import("../environment/merchant.mode").MerchantMode;
        environment: import("../../generated/prisma").$Enums.ApiKeyEnvironment;
        keyName: string;
    } | null>;
    static revokeKey(userId: string, keyId: string): Promise<void>;
    static listKeys(userId: string, merchantId: string): Promise<{
        id: string;
        name: string;
        environment: import("../../generated/prisma").$Enums.ApiKeyEnvironment;
        createdBy: string;
        status: string;
        isRevoked: boolean;
        capabilities: {
            simulation: boolean;
            livePayments: boolean;
        };
        createdAt: Date;
        lastUsedAt: Date | null;
    }[]>;
    static revokeAllKeys(merchantId: string, userId: string, reason: string): Promise<number>;
    static revokeLiveKeys(merchantId: string, userId: string, reason: string): Promise<number>;
}
//# sourceMappingURL=apikey.service.d.ts.map