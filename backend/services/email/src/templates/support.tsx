import { Text, Section } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";

interface SupportTicketCreatedEmailProps {
  ticketId: string;
  subject: string;
  category: string;
  message: string;
  supportUrl: string;
}

export const SupportTicketCreatedEmail = ({
  ticketId,
  subject,
  category,
  message,
  supportUrl,
}: SupportTicketCreatedEmailProps) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>Support request received</Text>

    <Text style={emailStyles.paragraph}>
      We've received your support request and added it to our support queue. Our
      team will review it and get back to you if a response is required.
    </Text>

    <Section>
      <Text style={emailStyles.detailRow}>
        <span style={emailStyles.detailLabel}>Ticket ID</span>
        <span style={emailStyles.detailValue}>{ticketId}</span>
      </Text>

      <Text style={emailStyles.detailRow}>
        <span style={emailStyles.detailLabel}>Category</span>
        <span style={emailStyles.detailValue}>{category}</span>
      </Text>

      <Text style={emailStyles.detailRow}>
        <span style={emailStyles.detailLabel}>Subject</span>
        <span style={emailStyles.detailValue}>{subject}</span>
      </Text>
    </Section>

    <Text style={{ ...emailStyles.paragraph, marginTop: "20px" }}>
      <strong>Your message</strong>
    </Text>

    <Section style={emailStyles.warningBox}>
      <Text style={emailStyles.paragraph}>{message}</Text>
    </Section>

    <Text style={{ ...emailStyles.paragraph, marginTop: "20px" }}>
      Please keep this ticket ID for reference if you need to follow up.
    </Text>

    <Text style={{ ...emailStyles.paragraph, marginTop: "16px" }}>
      Need additional help?{" "}
      <a href={supportUrl} style={{ color: "#0B1220", fontWeight: 600 }}>
        Visit our support center
      </a>
      .
    </Text>

    <Text
      style={{ ...emailStyles.paragraph, marginTop: "16px", color: "#666" }}
    >
      This is an automated confirmation that your support request was
      successfully received.
    </Text>
  </EmailLayout>
);
