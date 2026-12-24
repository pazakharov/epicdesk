export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export const MAIL_PORT = Symbol('MAIL_PORT');

export interface MailPort {
  sendVerificationEmail(to: string, link: string): Promise<void>;
  sendPasswordResetEmail(to: string, link: string): Promise<void>;
}
