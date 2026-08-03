// backend/shared/src/domain/email/templates/security.tsx
// this is consolidated too, security-category templates; login, password, 2FA. These
// are deliberately terse and factual: security emails purposely reads like an
// alert, not a newsletter.

import { Text, Section } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";

// ---------- Login alert ----------
interface LoginAlertProps {
  timestamp: string;
  ipAddress?: string;
  location?: string;
  device?: string;
  supportUrl: string;
}

export const LoginAlertEmail = ({
  timestamp,
  ipAddress,
  location,
  device,
  supportUrl,
}: LoginAlertProps) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>New sign-in to your account</Text>
    <Text style={emailStyles.paragraph}>
      Your EBINUM account was accessed on {timestamp}.
    </Text>

    <Section>
      {location && (
        <Text style={emailStyles.detailRow}>
          <span style={emailStyles.detailLabel}>Location</span>
          <span style={emailStyles.detailValue}>{location}</span>
        </Text>
      )}
      {ipAddress && (
        <Text style={emailStyles.detailRow}>
          <span style={emailStyles.detailLabel}>IP address</span>
          <span style={emailStyles.detailValue}>{ipAddress}</span>
        </Text>
      )}
      {device && (
        <Text style={emailStyles.detailRow}>
          <span style={emailStyles.detailLabel}>Device</span>
          <span style={emailStyles.detailValue}>{device}</span>
        </Text>
      )}
    </Section>

    <Text style={{ ...emailStyles.paragraph, marginTop: "20px" }}>
      If this wasn't you,{" "}
      <a href={supportUrl} style={{ color: "#0B1220", fontWeight: 600 }}>
        secure your account immediately
      </a>
      .
    </Text>
  </EmailLayout>
);

// ---------- Password changed confirmation ----------
interface PasswordChangedProps {
  timestamp: string;
  supportUrl: string;
}

export const PasswordChangedEmail = ({
  timestamp,
  supportUrl,
}: PasswordChangedProps) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>Your password was changed</Text>
    <Text style={emailStyles.paragraph}>
      Your EBINUM account password was changed on {timestamp}.
    </Text>
    <Text style={emailStyles.paragraph}>
      If you didn't make this change,{" "}
      <a href={supportUrl} style={{ color: "#0B1220", fontWeight: 600 }}>
        contact support immediately
      </a>{" "}
      — your account may be compromised.
    </Text>
  </EmailLayout>
);

// ---------- 2FA enabled/disabled ----------
interface TwoFactorToggledProps {
  enabled: boolean;
  timestamp: string;
  supportUrl: string;
}

export const TwoFactorToggledEmail = ({
  enabled,
  timestamp,
  supportUrl,
}: TwoFactorToggledProps) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>
      Two-factor authentication {enabled ? "enabled" : "disabled"}
    </Text>
    <Text style={emailStyles.paragraph}>
      Two-factor authentication was {enabled ? "turned on" : "turned off"} for
      your EBINUM account on {timestamp}.
    </Text>

    {!enabled && (
      <Section style={emailStyles.warningBox}>
        <Text style={emailStyles.warningText}>
          Your account is now less protected. If you didn't make this change,
          secure your account immediately.
        </Text>
      </Section>
    )}

    <Text style={{ ...emailStyles.paragraph, marginTop: "16px" }}>
      Didn't request this?{" "}
      <a href={supportUrl} style={{ color: "#0B1220", fontWeight: 600 }}>
        Contact support
      </a>
      .
    </Text>
  </EmailLayout>
);
