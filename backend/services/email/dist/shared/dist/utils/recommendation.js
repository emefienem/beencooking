"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildRecommendation = buildRecommendation;
/**
 * Build a recommendation based on risk score and level.
 * Merchant-facing guidance.
 */
function buildRecommendation(risk) {
    // Hard rules first
    if (risk.rulesTriggered.includes("SUSPICIOUS_IP"))
        return "DECLINE";
    if (risk.rulesTriggered.includes("SUSPICIOUS_DEVICE"))
        return "DECLINE";
    if (risk.rulesTriggered.includes("BLACKLISTED_ACTOR"))
        return "DECLINE";
    // Level-based rules
    switch (risk.level) {
        case "LOW":
            return "APPROVE";
        case "MEDIUM":
            return "REVIEW";
        case "HIGH":
            return "REVIEW";
        case "BLOCKED":
            return "DECLINE";
        default:
            return "REVIEW";
    }
}
