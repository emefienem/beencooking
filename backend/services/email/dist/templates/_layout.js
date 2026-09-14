"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emailStyles = exports.EmailLayout = void 0;
const jsx_runtime_1 = require("react/jsx-runtime");
// backend/services/email/src/templates/_layout.tsx
const components_1 = require("@react-email/components");
/**
 * Shared wrapper for every EBINUM transactional email. i am keeping this visually
 * boring and consistent; the goal is instant recognizability and trust,
 * not creative flair. every merchant/customer email should look like it
 * came from the same company.
 */
const EmailLayout = ({ children }) => ((0, jsx_runtime_1.jsxs)(components_1.Html, { children: [(0, jsx_runtime_1.jsx)(components_1.Head, {}), (0, jsx_runtime_1.jsx)(components_1.Body, { style: main, children: (0, jsx_runtime_1.jsxs)(components_1.Container, { style: container, children: [(0, jsx_runtime_1.jsx)(components_1.Section, { style: header, children: (0, jsx_runtime_1.jsx)(components_1.Text, { style: logoText, children: "EBINUM" }) }), (0, jsx_runtime_1.jsx)(components_1.Section, { style: content, children: children }), (0, jsx_runtime_1.jsx)(components_1.Hr, { style: hr }), (0, jsx_runtime_1.jsx)(components_1.Section, { children: (0, jsx_runtime_1.jsxs)(components_1.Text, { style: footerText, children: ["EBINUM Payments\u2014 intelligent payment infrastructure.", (0, jsx_runtime_1.jsx)(components_1.Link, { href: process.env.APP_URL, style: footerLink, children: "ebinumpay.com" })] }) })] }) })] }));
exports.EmailLayout = EmailLayout;
const main = {
    backgroundColor: "#F6F7FB",
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
};
const container = {
    margin: "0 auto",
    padding: "32px 24px",
    maxWidth: "480px",
};
const header = {
    paddingBottom: "24px",
};
const logoText = {
    fontSize: "18px",
    fontWeight: 700,
    color: "#0B1220",
    letterSpacing: "-0.02em",
};
const content = {
    backgroundColor: "#FFFFFF",
    borderRadius: "12px",
    padding: "32px",
    border: "1px solid #DFE3EE",
};
const hr = {
    borderColor: "#DFE3EE",
    margin: "24px 0",
};
const footerText = {
    fontSize: "12px",
    color: "#9AA1B4",
    lineHeight: "18px",
};
const footerLink = {
    color: "#9AA1B4",
    textDecoration: "underline",
};
exports.emailStyles = {
    heading: {
        fontSize: "20px",
        fontWeight: 700,
        color: "#0B1220",
        marginBottom: "8px",
    },
    paragraph: {
        fontSize: "14px",
        color: "#4B5265",
        lineHeight: "22px",
    },
    amountText: {
        fontSize: "28px",
        fontWeight: 700,
        color: "#0B1220",
        margin: "16px 0",
    },
    detailRow: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: "13px",
        padding: "8px 0",
        borderBottom: "1px solid #EEF0F8",
    },
    detailLabel: {
        color: "#9AA1B4",
    },
    detailValue: {
        color: "#0B1220",
        fontFamily: "monospace",
    },
    button: {
        backgroundColor: "#0B1220",
        borderRadius: "8px",
        color: "#FFFFFF",
        fontSize: "14px",
        fontWeight: 600,
        textDecoration: "none",
        padding: "12px 24px",
        display: "inline-block",
        marginTop: "16px",
    },
    warningBox: {
        backgroundColor: "#FEF3F2",
        border: "1px solid #FECDCA",
        borderRadius: "8px",
        padding: "16px",
        marginTop: "16px",
    },
    warningText: {
        fontSize: "13px",
        color: "#B42318",
        lineHeight: "20px",
    },
    buttonContainer: {
        textAlign: "center",
        margin: "24px 0",
    },
    primaryButton: {
        backgroundColor: "#0B1220",
        color: "#FFFFFF",
        padding: "12px 24px",
        borderRadius: "6px",
        textDecoration: "none",
        display: "inline-block",
        fontWeight: 600,
    },
    listContainer: {
        margin: "12px 0 20px 0",
        padding: "0",
    },
    listItem: {
        margin: "4px 0",
        fontSize: "14px",
        lineHeight: "1.5",
    },
};
