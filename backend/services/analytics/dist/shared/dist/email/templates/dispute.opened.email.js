"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisputeOpenedEmail = void 0;
const jsx_runtime_1 = require("react/jsx-runtime");
// backend/shared/src/domain/email/templates/dispute.opened.email.tsx
const components_1 = require("@react-email/components");
const _layout_1 = require("./_layout");
const DisputeOpenedEmail = ({ merchantBusinessName, amount, reason, transactionId, dashboardUrl, }) => ((0, jsx_runtime_1.jsxs)(_layout_1.EmailLayout, { children: [(0, jsx_runtime_1.jsx)(components_1.Text, { style: _layout_1.emailStyles.heading, children: "A dispute was opened" }), (0, jsx_runtime_1.jsxs)(components_1.Text, { style: _layout_1.emailStyles.paragraph, children: ["Hi ", merchantBusinessName, ", a customer's bank has disputed a charge.", " ", (0, jsx_runtime_1.jsx)("strong", { children: amount }), " has been held from your balance pending resolution."] }), (0, jsx_runtime_1.jsx)(components_1.Section, { style: _layout_1.emailStyles.warningBox, children: (0, jsx_runtime_1.jsxs)(components_1.Text, { style: _layout_1.emailStyles.warningText, children: ["Reason: ", reason, (0, jsx_runtime_1.jsx)("br", {}), "Transaction: ", transactionId.slice(0, 12), "\u2026"] }) }), (0, jsx_runtime_1.jsx)(components_1.Text, { style: _layout_1.emailStyles.paragraph, children: "Review the dispute and respond with evidence from your dashboard." }), (0, jsx_runtime_1.jsx)("a", { href: dashboardUrl, style: _layout_1.emailStyles.button, children: "Review dispute" })] }));
exports.DisputeOpenedEmail = DisputeOpenedEmail;
exports.default = exports.DisputeOpenedEmail;
