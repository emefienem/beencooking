import { ThreeDSecureData } from "../rails/base/payment.base.interface";
export declare class ThreeDSecureService {
    /**
     * 3D Secure 2.0 implementation
     * Reduces fraud and shifts liability to issuer
     *
     * Required for:
     * - Strong Customer Authentication (SCA) in EU
     * - Recommended globally for fraud prevention
     */
    static initiateAuthentication(request: {
        amount: number;
        currency: string;
        cardToken: string;
        customer: {
            email?: string;
            phone?: string;
            billingAddress?: any;
        };
    }): Promise<{
        authenticationId: string;
        redirectUrl?: string;
        challengeRequired: boolean;
    }>;
    static completeAuthentication(authenticationId: string): Promise<ThreeDSecureData>;
}
