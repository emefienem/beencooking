import { UserRole } from "../generated/prisma";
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
        isDemo?: boolean;
        demoExpiresAt?: string;
    };
}
//# sourceMappingURL=auth-ports.d.ts.map