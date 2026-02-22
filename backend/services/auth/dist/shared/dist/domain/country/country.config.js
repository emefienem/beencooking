"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CurrencyConverter = exports.CountryService = exports.COUNTRY_CONFIGS = exports.Currency = exports.SupportedCountry = void 0;
// backend/shared/src/domain/country/country.config.ts
var SupportedCountry;
(function (SupportedCountry) {
    // europe (MVP - Active)
    SupportedCountry["DE"] = "DE";
    SupportedCountry["FR"] = "FR";
    SupportedCountry["IT"] = "IT";
    SupportedCountry["ES"] = "ES";
    SupportedCountry["NL"] = "NL";
    SupportedCountry["BE"] = "BE";
    SupportedCountry["AT"] = "AT";
    SupportedCountry["IE"] = "IE";
    SupportedCountry["PT"] = "PT";
    // Africa (Future - Coming Soon)
    SupportedCountry["NG"] = "NG";
    SupportedCountry["KE"] = "KE";
    SupportedCountry["GH"] = "GH";
    SupportedCountry["ZA"] = "ZA";
    SupportedCountry["EG"] = "EG";
})(SupportedCountry || (exports.SupportedCountry = SupportedCountry = {}));
var Currency;
(function (Currency) {
    // Europe (MVP)
    Currency["EUR"] = "EUR";
    // Africa (Future)
    Currency["NGN"] = "NGN";
    Currency["KES"] = "KES";
    Currency["GHS"] = "GHS";
    Currency["ZAR"] = "ZAR";
    Currency["EGP"] = "EGP";
})(Currency || (exports.Currency = Currency = {}));
exports.COUNTRY_CONFIGS = {
    // ========== EUROPE (MVP - ACTIVE) ==========
    [SupportedCountry.DE]: {
        code: SupportedCountry.DE,
        name: "Germany",
        currency: Currency.EUR,
        region: "EUROPE",
        isActive: true,
        flagEmoji: "🇩🇪",
        phonePrefix: "+49",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
        taxRate: 0.19,
    },
    [SupportedCountry.FR]: {
        code: SupportedCountry.FR,
        name: "France",
        currency: Currency.EUR,
        region: "EUROPE",
        isActive: true,
        flagEmoji: "🇫🇷",
        phonePrefix: "+33",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
        taxRate: 0.2,
    },
    [SupportedCountry.IT]: {
        code: SupportedCountry.IT,
        name: "Italy",
        currency: Currency.EUR,
        region: "EUROPE",
        isActive: true,
        flagEmoji: "🇮🇹",
        phonePrefix: "+39",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
        taxRate: 0.22,
    },
    [SupportedCountry.ES]: {
        code: SupportedCountry.ES,
        name: "Spain",
        currency: Currency.EUR,
        region: "EUROPE",
        isActive: true,
        flagEmoji: "🇪🇸",
        phonePrefix: "+34",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
        taxRate: 0.21,
    },
    [SupportedCountry.NL]: {
        code: SupportedCountry.NL,
        name: "Netherlands",
        currency: Currency.EUR,
        region: "EUROPE",
        isActive: true,
        flagEmoji: "🇳🇱",
        phonePrefix: "+31",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
        taxRate: 0.21,
    },
    [SupportedCountry.BE]: {
        code: SupportedCountry.BE,
        name: "Belgium",
        currency: Currency.EUR,
        region: "EUROPE",
        isActive: true,
        flagEmoji: "🇧🇪",
        phonePrefix: "+32",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
        taxRate: 0.21,
    },
    [SupportedCountry.AT]: {
        code: SupportedCountry.AT,
        name: "Austria",
        currency: Currency.EUR,
        region: "EUROPE",
        isActive: true,
        flagEmoji: "🇦🇹",
        phonePrefix: "+43",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
        taxRate: 0.2,
    },
    [SupportedCountry.IE]: {
        code: SupportedCountry.IE,
        name: "Ireland",
        currency: Currency.EUR,
        region: "EUROPE",
        isActive: true,
        flagEmoji: "🇮🇪",
        phonePrefix: "+353",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
        taxRate: 0.23,
    },
    [SupportedCountry.PT]: {
        code: SupportedCountry.PT,
        name: "Portugal",
        currency: Currency.EUR,
        region: "EUROPE",
        isActive: true,
        flagEmoji: "🇵🇹",
        phonePrefix: "+351",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
        taxRate: 0.23,
    },
    // ========== AFRICA (FUTURE - INACTIVE) ==========
    [SupportedCountry.NG]: {
        code: SupportedCountry.NG,
        name: "Nigeria",
        currency: Currency.NGN,
        region: "AFRICA",
        isActive: false, // Coming soon!
        flagEmoji: "🇳🇬",
        phonePrefix: "+234",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER", "WALLET"], // e.g., Paystack
    },
    [SupportedCountry.KE]: {
        code: SupportedCountry.KE,
        name: "Kenya",
        currency: Currency.KES,
        region: "AFRICA",
        isActive: false,
        flagEmoji: "🇰🇪",
        phonePrefix: "+254",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER", "WALLET"], // e.g., M-Pesa
    },
    [SupportedCountry.GH]: {
        code: SupportedCountry.GH,
        name: "Ghana",
        currency: Currency.GHS,
        region: "AFRICA",
        isActive: false,
        flagEmoji: "🇬🇭",
        phonePrefix: "+233",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER", "WALLET"],
    },
    [SupportedCountry.ZA]: {
        code: SupportedCountry.ZA,
        name: "South Africa",
        currency: Currency.ZAR,
        region: "AFRICA",
        isActive: false,
        flagEmoji: "🇿🇦",
        phonePrefix: "+27",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
    },
    [SupportedCountry.EG]: {
        code: SupportedCountry.EG,
        name: "Egypt",
        currency: Currency.EGP,
        region: "AFRICA",
        isActive: false,
        flagEmoji: "🇪🇬",
        phonePrefix: "+20",
        kycRequired: true,
        paymentMethods: ["CARD", "BANK_TRANSFER"],
    },
};
class CountryService {
    /**
     * Get all active countries (for MVP registration)
     */
    static getActiveCountries() {
        return Object.values(exports.COUNTRY_CONFIGS).filter((c) => c.isActive);
    }
    /**
     * Get countries by region
     */
    static getCountriesByRegion(region) {
        return Object.values(exports.COUNTRY_CONFIGS).filter((c) => c.region === region);
    }
    /**
     * Get currency for a country
     */
    static getCurrencyForCountry(country) {
        return exports.COUNTRY_CONFIGS[country].currency;
    }
    /**
     * Validate if country is active (for registration)
     */
    static isCountryActive(country) {
        return exports.COUNTRY_CONFIGS[country]?.isActive ?? false;
    }
    /**
     * Get config for a country
     */
    static getCountryConfig(country) {
        const config = exports.COUNTRY_CONFIGS[country];
        if (!config) {
            throw new Error(`Country ${country} not supported`);
        }
        return config;
    }
    /**
     * Check if payment method is supported in country
     */
    static isPaymentMethodSupported(country, method) {
        const config = exports.COUNTRY_CONFIGS[country];
        return config.paymentMethods.includes(method);
    }
    /**
     * Get all supported currencies (active countries only)
     */
    static getActiveCurrencies() {
        const currencies = new Set();
        Object.values(exports.COUNTRY_CONFIGS)
            .filter((c) => c.isActive)
            .forEach((c) => currencies.add(c.currency));
        return Array.from(currencies);
    }
    /**
     * Format currency amount
     */
    static formatCurrency(amount, currency) {
        const formatter = new Intl.NumberFormat("en-GB", {
            style: "currency",
            currency,
            minimumFractionDigits: 2,
        });
        return formatter.format(amount);
    }
    /**
     * Get currency symbol
     */
    static getCurrencySymbol(currency) {
        const symbols = {
            [Currency.EUR]: "€",
            [Currency.NGN]: "₦",
            [Currency.KES]: "KSh",
            [Currency.GHS]: "₵",
            [Currency.ZAR]: "R",
            [Currency.EGP]: "E£",
        };
        return symbols[currency] || currency;
    }
}
exports.CountryService = CountryService;
// ==================== CURRENCY CONVERSION (FUTURE THINGS) ====================
class CurrencyConverter {
    /**
     * Convert amount from one currency to another
     * (Placeholder for future implementation with live exchange rates)
     */
    static async convert(amount, from, to) {
        if (from === to) {
            return { amount, rate: 1 };
        }
        // TODO: Integrate with exchange rate API (e.g., exchangerate-api.com)
        // for my MVP, throw error if conversion needed
        throw new Error("Cross-currency payments not yet supported");
    }
    /**
     * Check if currencies are compatible (for my MVP, only same currency)
     */
    static areCompatible(currency1, currency2) {
        return currency1 === currency2;
    }
}
exports.CurrencyConverter = CurrencyConverter;
