import { Decimal } from "@shared/generated/prisma/runtime/library";

export type Currency = "EUR";

const CURRENCY_DECIMALS: Record<Currency, number> = {
  EUR: 2,
};

export class Money {
  readonly amount: Decimal;
  readonly currency: Currency;

  constructor(amount: Decimal | string | number, currency: Currency) {
    this.amount = new Decimal(amount);
    this.currency = currency;
  }

  round(): Money {
    return new Money(
      this.amount.toDecimalPlaces(
        CURRENCY_DECIMALS[this.currency],
        Decimal.ROUND_HALF_EVEN
      ),
      this.currency
    );
  }

  plus(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.amount.plus(other.amount), this.currency);
  }

  minus(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.amount.minus(other.amount), this.currency);
  }

  multiply(rate: Decimal | string | number): Money {
    return new Money(this.amount.mul(rate), this.currency);
  }

  isNegative(): boolean {
    return this.amount.isNegative();
  }

  equals(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.amount.equals(other.amount);
  }

  private assertSameCurrency(other: Money) {
    if (this.currency !== other.currency) {
      throw new Error("Currency mismatch");
    }
  }
}
