"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentFailureCode = void 0;
var PaymentFailureCode;
(function (PaymentFailureCode) {
    PaymentFailureCode["INSUFFICIENT_FUNDS"] = "insufficient_funds";
    PaymentFailureCode["CARD_DECLINED"] = "card_declined";
    PaymentFailureCode["INVALID_CARD"] = "invalid_card";
    PaymentFailureCode["EXPIRED_CARD"] = "expired_card";
    PaymentFailureCode["NETWORK_ERROR"] = "network_error";
    PaymentFailureCode["FRAUD_SUSPECTED"] = "fraud_suspected";
    PaymentFailureCode["RISK_BLOCKED"] = "risk_blocked";
    PaymentFailureCode["GATEWAY_ERROR"] = "gateway_error";
})(PaymentFailureCode || (exports.PaymentFailureCode = PaymentFailureCode = {}));
