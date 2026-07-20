export function formatCardNumber(value: string): string {
  const v = value.replace(/\s+/g, "").replace(/[^0-9]/gi, "");
  const matches = v.match(/\d{4,16}/g);
  const match = (matches && matches[0]) || "";
  const parts = [];

  for (let i = 0, len = match.length; i < len; i += 4) {
    parts.push(match.substring(i, i + 4));
  }

  return parts.length ? parts.join(" ") : value;
}

export function formatExpiryDate(value: string): string {
  const v = value.replace(/\s+/g, "").replace(/[^0-9]/gi, "");
  if (v.length >= 2) {
    return `${v.substring(0, 2)}/${v.substring(2, 4)}`;
  }
  return v;
}

export function validateCardNumber(number: string): boolean {
  const cleaned = number.replace(/\s/g, "");
  return cleaned.length >= 13 && cleaned.length <= 19;
}

export function detectCardBrand(number: string): string {
  const cleaned = number.replace(/\s/g, "");
  if (cleaned.startsWith("4")) return "Visa";
  if (cleaned.startsWith("5")) return "Mastercard";
  if (cleaned.startsWith("3")) return "Amex";

  //add verve later (nigeria)
  return "Unknown";
}

// frontend utils
export function formatMoney(
  currency: string,
  amount: number,
  locale?: string,
): string {
  if (isNaN(amount)) return "Invalid amount";

  // Default locale map based on currency
  const currencyLocaleMap: Record<string, string> = {
    EUR: "de-DE",
    NGN: "en-NG",
    KES: "en-KE",
    GHS: "en-GH",
    ZAR: "en-ZA",
    EGP: "ar-EG",
  };

  const usedLocale = locale || currencyLocaleMap[currency] || "en-US";

  return new Intl.NumberFormat(usedLocale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function deriveRiskRecommendation(
  level: "LOW" | "MEDIUM" | "HIGH" | "BLOCKED",
) {
  switch (level) {
    case "LOW":
      return "Low risk transaction. Safe to proceed.";
    case "MEDIUM":
      return "Moderate risk. Monitor carefully.";
    case "HIGH":
      return "High risk detected. Manual review recommended.";
    case "BLOCKED":
      return "Transaction blocked due to severe fraud risk.";
  }
}

export function getOrCreateIdempotencyKey(key: string) {
  let value = sessionStorage.getItem(key);

  if (!value) {
    value = crypto.randomUUID();
    sessionStorage.setItem(key, value);
  }

  return value;
}

export function clearIdempotencyKey(key: string) {
  sessionStorage.removeItem(key);
}
