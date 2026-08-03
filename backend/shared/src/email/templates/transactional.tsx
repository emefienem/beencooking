// backend/shared/src/domain/email/templates/transactional.tsx

// this is consolidated: the remaining transactional templates, grouped since
// they're structurally near-identical to the ones already written

import { Text, Section } from "@react-email/components";
import * as React from "react";
import { EmailLayout, emailStyles } from "./_layout";

// ---------- Payment failed (merchant) ----------
interface PaymentFailedProps {
  merchantBusinessName: string;
  amount: string;
  failureReason: string;
  transactionId: string;
}

export const PaymentFailedMerchantEmail = ({
  merchantBusinessName,
  amount,
  failureReason,
  transactionId,
}: PaymentFailedProps) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>Payment failed</Text>
    <Text style={emailStyles.paragraph}>
      Hi {merchantBusinessName}, a payment attempt of {amount} did not go
      through.
    </Text>
    <Section style={emailStyles.warningBox}>
      <Text style={emailStyles.warningText}>
        Reason: {failureReason}
        <br />
        Transaction: {transactionId.slice(0, 12)}…
      </Text>
    </Section>
  </EmailLayout>
);

// ---------- Refund issued (merchant confirmation) ----------
interface RefundIssuedProps {
  merchantBusinessName: string;
  amount: string;
  transactionId: string;
  reason: string;
}

export const RefundIssuedMerchantEmail = ({
  merchantBusinessName,
  amount,
  transactionId,
  reason,
}: RefundIssuedProps) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>Refund issued</Text>
    <Text style={emailStyles.paragraph}>
      Hi {merchantBusinessName}, a refund of <strong>{amount}</strong> has been
      processed.
    </Text>
    <Section>
      <Text style={emailStyles.detailRow}>
        <span style={emailStyles.detailLabel}>Reason</span>
        <span style={emailStyles.detailValue}>{reason}</span>
      </Text>
      <Text style={emailStyles.detailRow}>
        <span style={emailStyles.detailLabel}>Transaction</span>
        <span style={emailStyles.detailValue}>
          {transactionId.slice(0, 12)}…
        </span>
      </Text>
    </Section>
  </EmailLayout>
);

// ---------- Dispute resolved (merchant) ----------
interface DisputeResolvedProps {
  merchantBusinessName: string;
  outcome: "MERCHANT_WON" | "CUSTOMER_WON";
  amount: string;
  transactionId: string;
}

export const DisputeResolvedEmail = ({
  merchantBusinessName,
  outcome,
  amount,
  transactionId,
}: DisputeResolvedProps) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>
      {outcome === "MERCHANT_WON" ? "Dispute won" : "Dispute lost"}
    </Text>
    <Text style={emailStyles.paragraph}>
      Hi {merchantBusinessName}, the dispute on transaction{" "}
      {transactionId.slice(0, 12)}… for {amount} has been resolved.
    </Text>
    {outcome === "MERCHANT_WON" ? (
      <Text style={emailStyles.paragraph}>
        The held funds have been released back to your balance.
      </Text>
    ) : (
      <Section style={emailStyles.warningBox}>
        <Text style={emailStyles.warningText}>
          The disputed amount has been permanently deducted as a chargeback.
        </Text>
      </Section>
    )}
  </EmailLayout>
);

// ---------- Payment receipt (customer) ----------
// BLOCKED: see integration notes — CreatePaymentIntentInput doesn't
// currently capture a customer email, so this template exists and is
// wired into EmailService, but nothing calls it with a real address yet.
interface PaymentReceiptProps {
  merchantBusinessName: string;
  amount: string;
  transactionId: string;
}

export const PaymentReceiptCustomerEmail = ({
  merchantBusinessName,
  amount,
  transactionId,
}: PaymentReceiptProps) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>Payment receipt</Text>
    <Text style={emailStyles.paragraph}>
      Your payment to {merchantBusinessName} was successful.
    </Text>
    <Text style={emailStyles.amountText}>{amount}</Text>
    <Text style={emailStyles.paragraph}>
      Reference: {transactionId.slice(0, 12)}…
    </Text>
  </EmailLayout>
);
