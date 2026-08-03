"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PasswordResetEmail = void 0;
const jsx_runtime_1 = require("react/jsx-runtime");
// backend/shared/src/domain/email/templates/password.reset.email.tsx
const components_1 = require("@react-email/components");
const _layout_1 = require("./_layout");
const PasswordResetEmail = ({ resetUrl, expiresInMinutes }) => ((0, jsx_runtime_1.jsxs)(_layout_1.EmailLayout, { children: [(0, jsx_runtime_1.jsx)(components_1.Text, { style: _layout_1.emailStyles.heading, children: "Reset your password" }), (0, jsx_runtime_1.jsxs)(components_1.Text, { style: _layout_1.emailStyles.paragraph, children: ["We received a request to reset your EBINUM password. This link expires in", " ", expiresInMinutes, " minutes."] }), (0, jsx_runtime_1.jsx)("a", { href: resetUrl, style: _layout_1.emailStyles.button, children: "Reset password" }), (0, jsx_runtime_1.jsx)(components_1.Text, { style: { ..._layout_1.emailStyles.paragraph, marginTop: "24px" }, children: "If you didn't request this, you can safely ignore this email \u2014 your password won't change unless you click the link above." })] }));
exports.PasswordResetEmail = PasswordResetEmail;
exports.default = exports.PasswordResetEmail;
