interface SignUpConfirmationProps {
    email: string;
    dashboardUrl: string;
    supportUrl: string;
}
interface LoginAlertProps {
    timestamp: string;
    ipAddress?: string;
    location?: string;
    device?: string;
    supportUrl: string;
}
export declare const SignUpConfirmationEmail: ({ email, dashboardUrl, supportUrl, }: SignUpConfirmationProps) => import("react").JSX.Element;
export declare const LoginAlertEmail: ({ timestamp, ipAddress, location, device, supportUrl, }: LoginAlertProps) => import("react").JSX.Element;
interface PasswordChangedProps {
    timestamp: string;
    supportUrl: string;
}
export declare const PasswordChangedEmail: ({ timestamp, supportUrl, }: PasswordChangedProps) => import("react").JSX.Element;
interface TwoFactorToggledProps {
    enabled: boolean;
    timestamp: string;
    supportUrl: string;
}
export declare const TwoFactorToggledEmail: ({ enabled, timestamp, supportUrl, }: TwoFactorToggledProps) => import("react").JSX.Element;
export {};
