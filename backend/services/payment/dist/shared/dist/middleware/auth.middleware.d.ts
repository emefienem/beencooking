import { Request, Response, NextFunction } from "express";
import { ApiKeyVerifier, TokenVerifier } from "../auth/auth-ports";
export declare function createAuthMiddleware(apiKeyVerifier: ApiKeyVerifier, tokenVerifier: TokenVerifier): (req: Request, res: Response, next: NextFunction) => Promise<void | Response<any, Record<string, any>>>;
//# sourceMappingURL=auth.middleware.d.ts.map