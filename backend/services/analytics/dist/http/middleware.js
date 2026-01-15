"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = void 0;
// services/analytics/src/http/middleware.ts
const auth_middleware_1 = require("../../../../shared/src/middleware/auth.middleware");
const auth_verifier_js_1 = require("../../../auth/dist/service/auth.verifier.js");
const NoApiKeyVerifier = {
    async verify() {
        return null;
    },
};
exports.authenticate = (0, auth_middleware_1.createAuthMiddleware)(NoApiKeyVerifier, auth_verifier_js_1.AuthTokenVerifier);
