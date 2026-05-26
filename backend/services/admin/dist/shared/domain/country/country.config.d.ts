export declare enum SupportedCountry {
    DE = "DE",// Germany
    FR = "FR",// France
    IT = "IT",// Italy
    ES = "ES",// Spain
    NL = "NL",// Netherlands
    BE = "BE",// Belgium
    AT = "AT",// Austria
    IE = "IE",// Ireland
    PT = "PT",// Portugal
    NG = "NG",// Nigeria
    KE = "KE",// Kenya
    GH = "GH",// Ghana
    ZA = "ZA",// South Africa
    EG = "EG"
}
export declare enum Currency {
    EUR = "EUR",
    NGN = "NGN",
    KES = "KES",
    GHS = "GHS",
    ZAR = "ZAR",
    EGP = "EGP"
}
export interface CountryConfig {
    code: SupportedCountry;
    name: string;
    currency: Currency;
    region: "EUROPE" | "AFRICA";
    isActive: boolean;
    flagEmoji: string;
    phonePrefix: string;
    kycRequired: boolean;
    paymentMethods: string[];
    taxRate?: number;
}
export declare const COUNTRY_CONFIGS: Record<SupportedCountry, CountryConfig>;
export declare class CountryService {
    /**
     * Get all active countries (for MVP registration)
     */
    static getActiveCountries(): CountryConfig[];
    /**
     * Get countries by region
     */
    static getCountriesByRegion(region: "EUROPE" | "AFRICA"): CountryConfig[];
    /**
     * Get currency for a country
     */
    static getCurrencyForCountry(country: SupportedCountry): Currency;
    /**
     * Validate if country is active (for registration)
     */
    static isCountryActive(country: SupportedCountry): boolean;
    /**
     * Get config for a country
     */
    static getCountryConfig(country: SupportedCountry): CountryConfig;
    /**
     * Check if payment method is supported in country
     */
    static isPaymentMethodSupported(country: SupportedCountry, method: string): boolean;
    /**
     * Get all supported currencies (active countries only)
     */
    static getActiveCurrencies(): Currency[];
    /**
     * Format currency amount
     */
    static formatCurrency(amount: number, currency: Currency): string;
    /**
     * Get currency symbol
     */
    static getCurrencySymbol(currency: Currency): string;
}
export declare class CurrencyConverter {
    /**
     * Convert amount from one currency to another
     * (Placeholder for future implementation with live exchange rates)
     */
    static convert(amount: number, from: Currency, to: Currency): Promise<{
        amount: number;
        rate: number;
    }>;
    /**
     * Check if currencies are compatible (for my MVP, only same currency)
     */
    static areCompatible(currency1: Currency, currency2: Currency): boolean;
}
//# sourceMappingURL=country.config.d.ts.map