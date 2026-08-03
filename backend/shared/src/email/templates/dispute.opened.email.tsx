// backend/shared/src/domain/email/templates/dispute.opened.email.tsx
import { Text, Section } from "@react-email/components";
import * as React from "react";
import { EmailLayout, emailStyles } from "./_layout";

interface Props {
  merchantBusinessName: string;
  amount: string;
  reason: string;
  transactionId: string;
  dashboardUrl: string;
}

export const DisputeOpenedEmail = ({
  merchantBusinessName,
  amount,
  reason,
  transactionId,
  dashboardUrl,
}: Props) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>A dispute was opened</Text>
    <Text style={emailStyles.paragraph}>
      Hi {merchantBusinessName}, a customer's bank has disputed a charge.{" "}
      <strong>{amount}</strong> has been held from your balance pending
      resolution.
    </Text>

    <Section style={emailStyles.warningBox}>
      <Text style={emailStyles.warningText}>
        Reason: {reason}
        <br />
        Transaction: {transactionId.slice(0, 12)}…
      </Text>
    </Section>

    <Text style={emailStyles.paragraph}>
      Review the dispute and respond with evidence from your dashboard.
    </Text>

    <a href={dashboardUrl} style={emailStyles.button}>
      Review dispute
    </a>
  </EmailLayout>
);

export default DisputeOpenedEmail;
