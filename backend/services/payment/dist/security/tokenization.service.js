"use strict";
// export class TokenizationService {
//   /**
//    * CRITICAL: In production, this MUST call a PCI-compliant vault
//    * Options:
//    * - Network tokenization (Visa Token Service, Mastercard MDES)
//    * - Third-party vault (Basis Theory, VGS, Skyflow)
//    * - Your own PCI Level 1 certified vault
//    *
//    * NEVER store raw card numbers in your database
//    */
//   static async tokenizeCard(cardData: {
//     number: string;
//     expMonth: number;
//     expYear: number;
//     cvv: string;
//     holderName: string;
//   }): Promise<{
//     token: string;
//     last4: string;
//     brand: string;
//     fingerprint: string;
//   }> {
//     // TODO: Replace with actual vault integration
//     throw new Error(
//       "Tokenization service not implemented - REQUIRED for production"
//     );
//     // Example integration (pseudo-code):
//     /*
//     const response = await vaultProvider.tokenize({
//       card_number: cardData.number,
//       exp_month: cardData.expMonth,
//       exp_year: cardData.expYear,
//       cvv: cardData.cvv
//     });
//     return {
//       token: response.token,
//       last4: cardData.number.slice(-4),
//       brand: detectCardBrand(cardData.number),
//       fingerprint: response.fingerprint
//     };
//     */
//   }
//   static async detokenizeCard(token: string): Promise<{
//     last4: string;
//     brand: string;
//     expMonth: number;
//     expYear: number;
//   }> {
//     // TODO: Retrieve from vault (NEVER returns full PAN)
//     throw new Error("Detokenization not implemented");
//   }
//   static async deleteToken(token: string): Promise<void> {
//     // TODO: Remove from vault (PCI requirement when customer deletes card)
//     throw new Error("Token deletion not implemented");
//   }
// }
