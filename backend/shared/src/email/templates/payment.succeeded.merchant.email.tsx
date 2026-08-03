// backend/shared/src/domain/email/templates/payment.succeeded.merchant.email.tsx
import * as React from "react";
import { Text, Section } from "@react-email/components";

import { EmailLayout, emailStyles } from "./_layout";

interface Props {
  merchantBusinessName: string;
  amount: string;
  netAmount: string;
  transactionId: string;
  paymentMethod: string;
  environment: "LIVE" | "TEST";
}

const PaymentSucceededMerchantEmail: React.FC<Props> = ({
  merchantBusinessName,
  amount,
  netAmount,
  transactionId,
  paymentMethod,
  environment,
}: Props) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>Payment received</Text>
    <Text style={emailStyles.paragraph}>
      Hi {merchantBusinessName}, you just received a new payment.
    </Text>

    <Text style={emailStyles.amountText}>{amount}</Text>

    <Section>
      <Text style={emailStyles.detailRow}>
        <span style={emailStyles.detailLabel}>Net amount</span>
        <span style={emailStyles.detailValue}>{netAmount}</span>
      </Text>
      <Text style={emailStyles.detailRow}>
        <span style={emailStyles.detailLabel}>Method</span>
        <span style={emailStyles.detailValue}>{paymentMethod}</span>
      </Text>
      <Text style={emailStyles.detailRow}>
        <span style={emailStyles.detailLabel}>Transaction</span>
        <span style={emailStyles.detailValue}>
          {transactionId.slice(0, 12)}…
        </span>
      </Text>
    </Section>

    {environment === "TEST" && (
      <Section style={emailStyles.warningBox}>
        <Text style={emailStyles.warningText}>
          This was a TEST-mode payment — no real funds moved.
        </Text>
      </Section>
    )}
  </EmailLayout>
);

export default PaymentSucceededMerchantEmail;
