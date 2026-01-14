import { describe, it, expect } from "vitest";
import { Decimal } from "../../../shared/src/generated/prisma/runtime/library";
import { Money } from "../src/utils/money.util";
import { FeeCalculator } from "../src/utils/fee.calculator";

describe("Payment Precision & Financial Correctness", () => {
  describe("Decimal Safety", () => {
    it("prevents floating point errors", () => {
      expect(0.1 + 0.2).not.toBe(0.3);

      const precise = new Decimal("0.1").plus("0.2");
      expect(precise.toString()).toBe("0.3");
    });

    it("prevents cumulative rounding errors", () => {
      let total = new Decimal(0);
      for (let i = 0; i < 1000; i++) {
        total = total.plus("0.01");
      }
      expect(total.toString()).toBe("10");
    });
  });

  describe("Fee Calculations", () => {
    it("calculates Stripe-like fees correctly", () => {
      const amount = new Money("100.00", "EUR");
      const fee = FeeCalculator.calculateEbinumFee(amount);

      expect(fee.amount.toString()).toBe("3.20");
    });

    it("calculates correct net amount", () => {
      const amount = new Money("10.50", "EUR");
      const net = FeeCalculator.netAmount(amount);

      // 10.50 - (0.3045 + 0.30) = 9.8955 → rounded later
      expect(net.amount.toString()).toBe("9.8955");
    });

    it("handles very small amounts safely", () => {
      const amount = new Money("0.01", "EUR");
      const net = FeeCalculator.netAmount(amount);

      expect(net.isNegative()).toBe(true);
    });

    it("handles very large amounts correctly", () => {
      const amount = new Money("999999.99", "EUR");
      const net = FeeCalculator.netAmount(amount);

      expect(net.amount.greaterThan(0)).toBe(true);
    });
  });

  describe("Rounding (Banker's Rounding)", () => {
    it("rounds halves to nearest even", () => {
      const cases = [
        { value: "2.5", expected: "2" },
        { value: "3.5", expected: "4" },
        { value: "4.5", expected: "4" },
        { value: "5.5", expected: "6" },
      ];

      cases.forEach(({ value, expected }) => {
        const rounded = new Decimal(value).toDecimalPlaces(0);
        expect(rounded.toString()).toBe(expected);
      });
    });
  });

  //   describe("Currency Conversion", () => {
  //     it("converts USD → EUR with explicit rounding", () => {
  //       const usd = new Money("100.00", "USD");
  //       const eur = usd.multiply("0.85");

  //       expect(eur.round().amount.toString()).toBe("85.00");
  //     });

  //     it("maintains precision across multiple conversions", () => {
  //       const original = new Money("100.00", "USD");

  //       const eur = original.multiply("0.85");
  //       const gbp = eur.multiply("0.86");
  //       const backToUsd = gbp.multiply("1.37");

  //       expect(backToUsd.round().amount.toString()).toBe("100.05");
  //     });
  //   });

  describe("Refunds", () => {
    it("handles full refunds correctly", () => {
      const amount = new Money("100.00", "EUR");
      const net = FeeCalculator.netAmount(amount);

      expect(net.round().amount.toString()).toBe("96.80");
    });

    it("handles partial refunds proportionally", () => {
      const fee = new Money("3.20", "EUR");
      const halfRefundFee = fee.multiply("0.5");

      expect(halfRefundFee.round().amount.toString()).toBe("1.60");
    });
  });

  describe("Database Safety", () => {
    it("stores and retrieves decimals as strings safely", () => {
      const amount = new Decimal("123456.789");
      const stored = amount.toString();
      const retrieved = new Decimal(stored);

      expect(retrieved.equals(amount)).toBe(true);
    });
  });
});
