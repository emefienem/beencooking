// services/analytics/src/http/middleware.ts
import { createAuthMiddleware } from "../../../../shared/src/middleware/auth.middleware";
import { AuthTokenVerifier } from "../../../auth/dist/service/auth.verifier.js";
import { ApiKeyVerifier } from "@shared/auth/auth-ports";

const NoApiKeyVerifier: ApiKeyVerifier = {
  async verify() {
    return null;
  },
};

export const authenticate = createAuthMiddleware(
  NoApiKeyVerifier,
  AuthTokenVerifier
);
