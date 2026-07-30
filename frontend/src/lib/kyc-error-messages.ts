// lib/kyc-error-messages.ts

const FRIENDLY_MESSAGES: Record<string, string> = {
  businessRegistrationNumber: "Please enter your business registration number.",
  businessType: "Please select a business type.",
  businessDescription: "Please describe your business.",
  "businessAddress.line1": "Please enter your business address.",
  "businessAddress.city": "Please enter a city.",
  "businessAddress.postalCode": "Please enter a postal code.",
  "businessAddress.country": "Please enter a country.",
  ownerFirstName: "Please enter the owner's first name.",
  ownerLastName: "Please enter the owner's last name.",
  ownerEmail: "Please enter a valid email address.",
  ownerPhone: "Please enter a phone number.",
  ownerDateOfBirth: "Please enter a valid date of birth.",
  ownerIdNumber: "Please enter a government ID number.",
  "documents.identityDocument": "Please upload your identity document.",
  "documents.proofOfAddress": "Please upload your proof of address.",
  "documents.businessRegistrationCertificate":
    "Please upload your business registration certificate.",
  "bankAccount.accountHolderName": "Please enter the account holder's name.",
  "bankAccount.bankName": "Please enter the bank name.",
  "bankAccount.accountNumber": "Please enter an account number.",
  website: "Please enter a valid website URL.",
};

/** Maps raw backend validation strings ("field is required" / "field must be a valid X")
 *  to merchant-friendly copy. Falls back to the raw message if no mapping exists,
 *  so we never silently swallow an error the merchant needs to see. */
export function friendlyKYCError(raw: string): string {
  const fieldMatch = Object.keys(FRIENDLY_MESSAGES).find((key) =>
    raw.startsWith(key),
  );
  return fieldMatch ? FRIENDLY_MESSAGES[fieldMatch] : raw;
}

export function friendlyKYCErrors(raw: string[]): string[] {
  // de-dupe in case multiple raw messages map to the same friendly string
  return Array.from(new Set(raw.map(friendlyKYCError)));
}
