import { ApiKeyEnvironment } from "@shared/generated/prisma";
/** CENTRALIZED API KEY RULES */
export declare class ApiKeyPolicy {
    /** Check if merchant can generate live API keys */
    static canGenerateLiveKey(merchant: any): boolean;
    /** check if merchant can use specific key type */
    static canUseKey(environment: ApiKeyEnvironment, merchant: any): boolean;
    /** validate API key format */
    static validateKeyFormat(apiKey: string): boolean;
    /**
     * get key type from API key */
    static getKeyType(apiKey: string): "sk_test" | "sk_live" | null;
}
//# sourceMappingURL=api.key.policy.d.ts.map