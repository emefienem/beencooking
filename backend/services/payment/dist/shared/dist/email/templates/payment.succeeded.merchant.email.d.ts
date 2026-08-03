import * as React from "react";
interface Props {
    merchantBusinessName: string;
    amount: string;
    netAmount: string;
    transactionId: string;
    paymentMethod: string;
    environment: "LIVE" | "TEST";
}
declare const PaymentSucceededMerchantEmail: React.FC<Props>;
export default PaymentSucceededMerchantEmail;
//# sourceMappingURL=payment.succeeded.merchant.email.d.ts.map