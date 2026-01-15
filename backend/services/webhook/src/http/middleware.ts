// services/webhook/src/http/middleware.ts
import { createAuthMiddleware } from "@shared/middleware/auth.middleware";
import { ApiKeyService } from "../../../../shared/src/domain/api-keys/apikey.service";
import { TokenVerifier } from "@shared/auth/auth-ports";

const NoTokenVerifier: TokenVerifier = {
  verifyAccessToken() {
    throw new Error("JWT not supported for webhooks");
  },
};

export const authenticate = createAuthMiddleware(
  ApiKeyService,
  NoTokenVerifier
);
