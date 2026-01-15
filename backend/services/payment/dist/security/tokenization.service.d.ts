export declare class TokenizationService {
    /**
     * CRITICAL: In production, this MUST call a PCI-compliant vault
     * Options:
     * - Network tokenization (Visa Token Service, Mastercard MDES)
     * - Third-party vault (Basis Theory, VGS, Skyflow)
     * - Your own PCI Level 1 certified vault
     *
     * NEVER store raw card numbers in your database
     */
    static tokenizeCard(cardData: {
        number: string;
        expMonth: number;
        expYear: number;
        cvv: string;
        holderName: string;
    }): Promise<{
        token: string;
        last4: string;
        brand: string;
        fingerprint: string;
    }>;
    static detokenizeCard(token: string): Promise<{
        last4: string;
        brand: string;
        expMonth: number;
        expYear: number;
    }>;
    static deleteToken(token: string): Promise<void>;
}
