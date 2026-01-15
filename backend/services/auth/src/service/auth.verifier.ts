// backend/services/auth/src/service/auth-verifier.ts
import { TokenVerifier } from "../../../../shared/src/auth/auth-ports";
import { AuthService } from "./auth.service";

export const AuthTokenVerifier: TokenVerifier = {
  verifyAccessToken(token: string) {
    return AuthService.verifyAccessToken(token);
  },
};
