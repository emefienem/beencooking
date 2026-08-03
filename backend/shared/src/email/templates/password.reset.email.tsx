// backend/shared/src/domain/email/templates/password.reset.email.tsx
import { Text } from "@react-email/components";
import * as React from "react";
import { EmailLayout, emailStyles } from "./_layout";

interface Props {
  resetUrl: string;
  expiresInMinutes: number;
}

export const PasswordResetEmail = ({ resetUrl, expiresInMinutes }: Props) => (
  <EmailLayout>
    <Text style={emailStyles.heading}>Reset your password</Text>
    <Text style={emailStyles.paragraph}>
      We received a request to reset your EBINUM password. This link expires in{" "}
      {expiresInMinutes} minutes.
    </Text>

    <a href={resetUrl} style={emailStyles.button}>
      Reset password
    </a>

    <Text style={{ ...emailStyles.paragraph, marginTop: "24px" }}>
      If you didn't request this, you can safely ignore this email — your
      password won't change unless you click the link above.
    </Text>
  </EmailLayout>
);

export default PasswordResetEmail;
