import { Decimal } from "@shared/generated/prisma/runtime/library";
export type Currency = "EUR";
export declare class Money {
    readonly amount: Decimal;
    readonly currency: Currency;
    constructor(amount: Decimal | string | number, currency: Currency);
    round(): Money;
    plus(other: Money): Money;
    minus(other: Money): Money;
    multiply(rate: Decimal | string | number): Money;
    isNegative(): boolean;
    equals(other: Money): boolean;
    private assertSameCurrency;
}
