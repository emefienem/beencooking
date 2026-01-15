import { UserRole } from "@shared/generated/prisma";
export interface ApiKeyVerifier {
    verify(apiKey: string): Promise<{
        userId: string;
        email: string;
        merchantId: string;
        businessName: string;
        environment: "TEST" | "LIVE";
    } | null>;
}
export interface TokenVerifier {
    verifyAccessToken(token: string): {
        userId: string;
        role: UserRole;
        email: string;
    };
}
//# sourceMappingURL=auth-ports.d.ts.map