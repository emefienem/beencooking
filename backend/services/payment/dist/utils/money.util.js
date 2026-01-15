"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Money = void 0;
const library_1 = require("@shared/generated/prisma/runtime/library");
const CURRENCY_DECIMALS = {
    EUR: 2,
};
class Money {
    constructor(amount, currency) {
        this.amount = new library_1.Decimal(amount);
        this.currency = currency;
    }
    round() {
        return new Money(this.amount.toDecimalPlaces(CURRENCY_DECIMALS[this.currency], library_1.Decimal.ROUND_HALF_EVEN), this.currency);
    }
    plus(other) {
        this.assertSameCurrency(other);
        return new Money(this.amount.plus(other.amount), this.currency);
    }
    minus(other) {
        this.assertSameCurrency(other);
        return new Money(this.amount.minus(other.amount), this.currency);
    }
    multiply(rate) {
        return new Money(this.amount.mul(rate), this.currency);
    }
    isNegative() {
        return this.amount.isNegative();
    }
    equals(other) {
        this.assertSameCurrency(other);
        return this.amount.equals(other.amount);
    }
    assertSameCurrency(other) {
        if (this.currency !== other.currency) {
            throw new Error("Currency mismatch");
        }
    }
}
exports.Money = Money;
