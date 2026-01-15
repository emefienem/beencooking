"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ThreeDSecureService = void 0;
class ThreeDSecureService {
    /**
     * 3D Secure 2.0 implementation
     * Reduces fraud and shifts liability to issuer
     *
     * Required for:
     * - Strong Customer Authentication (SCA) in EU
     * - Recommended globally for fraud prevention
     */
    static async initiateAuthentication(request) {
        // TODO: Integrate with 3DS provider (e.g., processor's built-in, or Kount)
        throw new Error("3DS not implemented");
    }
    static async completeAuthentication(authenticationId) {
        // TODO: Verify 3DS challenge completion
        throw new Error("3DS completion not implemented");
    }
}
exports.ThreeDSecureService = ThreeDSecureService;
