interface SupportTicketCreatedEmailProps {
    ticketId: string;
    subject: string;
    category: string;
    message: string;
    supportUrl: string;
}
export declare const SupportTicketCreatedEmail: ({ ticketId, subject, category, message, supportUrl, }: SupportTicketCreatedEmailProps) => import("react").JSX.Element;
export {};
