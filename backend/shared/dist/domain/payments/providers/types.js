"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAdyenChargebackReasonLabel = getAdyenChargebackReasonLabel;
const ADYEN_CHARGEBACK_REASON_LABELS = {
    "10.1": "Card recovery bulletin",
    "10.2": "Lost card fraud",
    "10.3": "Stolen card fraud",
    "10.4": "Fraud — card-not-present transaction",
    "10.5": "Card-not-present fraud (Visa)",
    "11.1": "Card recovery bulletin",
    "11.2": "Declined authorization",
    "11.3": "No authorization obtained",
    "12.1": "Late presentment",
    "12.2": "Incorrect transaction currency",
    "12.3": "Incorrect account number",
    "12.4": "Invalid processing data",
    "12.5": "Incorrect transaction amount",
    "12.6": "Duplicate processing",
    "12.7": "Invalid data — transaction did not complete",
    "13.1": "Merchandise or services not received",
    "13.2": "Cancelled recurring transaction",
    "13.3": "Not as described / defective merchandise",
    "13.4": "Counterfeit merchandise",
    "13.5": "Misrepresentation",
    "13.6": "Credit not processed",
    "13.7": "Cancelled merchandise or services",
    "13.8": "Non-receipt of cash / cash dispute",
    "13.9": "Non-receipt of merchandise",
};
function getAdyenChargebackReasonLabel(code) {
    if (!code)
        return "Chargeback (reason not specified by issuer)";
    return (ADYEN_CHARGEBACK_REASON_LABELS[code] ?? `Chargeback (reason code ${code})`);
}
