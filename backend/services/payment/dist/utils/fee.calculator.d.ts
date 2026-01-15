import { Money } from "./money.util";
export declare class FeeCalculator {
    static calculateEbinumFee(amount: Money): Money;
    static netAmount(amount: Money): Money;
}
