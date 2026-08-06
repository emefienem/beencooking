import * as React from "react";
interface EmailLayoutProps {
    preview?: string;
    children: React.ReactNode;
}
/**
 * Shared wrapper for every EBINUM transactional email. i am keeping this visually
 * boring and consistent; the goal is instant recognizability and trust,
 * not creative flair. every merchant/customer email should look like it
 * came from the same company.
 */
export declare const EmailLayout: ({ children }: EmailLayoutProps) => React.JSX.Element;
export declare const emailStyles: {
    heading: {
        fontSize: string;
        fontWeight: number;
        color: string;
        marginBottom: string;
    };
    paragraph: {
        fontSize: string;
        color: string;
        lineHeight: string;
    };
    amountText: {
        fontSize: string;
        fontWeight: number;
        color: string;
        margin: string;
    };
    detailRow: {
        display: string;
        justifyContent: string;
        fontSize: string;
        padding: string;
        borderBottom: string;
    };
    detailLabel: {
        color: string;
    };
    detailValue: {
        color: string;
        fontFamily: string;
    };
    button: {
        backgroundColor: string;
        borderRadius: string;
        color: string;
        fontSize: string;
        fontWeight: number;
        textDecoration: string;
        padding: string;
        display: string;
        marginTop: string;
    };
    warningBox: {
        backgroundColor: string;
        border: string;
        borderRadius: string;
        padding: string;
        marginTop: string;
    };
    warningText: {
        fontSize: string;
        color: string;
        lineHeight: string;
    };
    buttonContainer: {
        textAlign: "center";
        margin: string;
    };
    primaryButton: {
        backgroundColor: string;
        color: string;
        padding: string;
        borderRadius: string;
        textDecoration: string;
        display: string;
        fontWeight: number;
    };
    listContainer: {
        margin: string;
        padding: string;
    };
    listItem: {
        margin: string;
        fontSize: string;
        lineHeight: string;
    };
};
export {};
