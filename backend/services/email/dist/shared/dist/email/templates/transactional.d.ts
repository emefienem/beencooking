import * as React from "react";
interface PaymentFailedProps {
    merchantBusinessName: string;
    amount: string;
    failureReason: string;
    transactionId: string;
}
export declare const PaymentFailedMerchantEmail: ({ merchantBusinessName, amount, failureReason, transactionId, }: PaymentFailedProps) => React.JSX.Element;
interface RefundIssuedProps {
    merchantBusinessName: string;
    amount: string;
    transactionId: string;
    reason: string;
}
export declare const RefundIssuedMerchantEmail: ({ merchantBusinessName, amount, transactionId, reason, }: RefundIssuedProps) => React.JSX.Element;
interface DisputeResolvedProps {
    merchantBusinessName: string;
    outcome: "MERCHANT_WON" | "CUSTOMER_WON";
    amount: string;
    transactionId: string;
}
export declare const DisputeResolvedEmail: ({ merchantBusinessName, outcome, amount, transactionId, }: DisputeResolvedProps) => React.JSX.Element;
interface PaymentReceiptProps {
    merchantBusinessName: string;
    amount: string;
    transactionId: string;
}
export declare const PaymentReceiptCustomerEmail: ({ merchantBusinessName, amount, transactionId, }: PaymentReceiptProps) => React.JSX.Element;
export {};
//# sourceMappingURL=transactional.d.ts.map