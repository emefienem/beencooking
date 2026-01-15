// services/auth/src/http/middleware.ts
import { createAuthMiddleware } from "../../../../shared/src/middleware/auth.middleware";
import { AuthService } from "../service/auth.service";
import { ApiKeyVerifier } from "@shared/auth/auth-ports";

const NoApiKeyVerifier: ApiKeyVerifier = {
  async verify() {
    return null;
  },
};

export const authenticate = createAuthMiddleware(NoApiKeyVerifier, AuthService);
