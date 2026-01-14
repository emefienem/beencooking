import { Money } from "./money.util";
import { Decimal } from "@shared/generated/prisma/runtime/library";

export class FeeCalculator {
  static calculateEbinumFee(amount: Money): Money {
    const percentageFee = amount.multiply("0.029");
    const fixedFee = new Money("0.30", amount.currency);

    return percentageFee.plus(fixedFee).round();
  }

  static netAmount(amount: Money): Money {
    return amount.minus(this.calculateEbinumFee(amount));
  }
}
