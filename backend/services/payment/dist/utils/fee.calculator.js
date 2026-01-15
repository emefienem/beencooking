"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FeeCalculator = void 0;
const money_util_1 = require("./money.util");
class FeeCalculator {
    static calculateEbinumFee(amount) {
        const percentageFee = amount.multiply("0.029");
        const fixedFee = new money_util_1.Money("0.30", amount.currency);
        return percentageFee.plus(fixedFee).round();
    }
    static netAmount(amount) {
        return amount.minus(this.calculateEbinumFee(amount));
    }
}
exports.FeeCalculator = FeeCalculator;
