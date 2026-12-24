import { Injectable, Logger } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { passwordResetEmail, verificationEmail } from './mail.templates.js';
import type { MailMessage, MailPort } from './mail.port.js';

@Injectable()
export class SmtpMailAdapter implements MailPort {
  private readonly logger = new Logger('Mail');

  constructor(private readonly mailer: Mailer) {}

  private async send(kind: string, message: MailMessage): Promise<void> {
    try {
      const result = await this.mailer.send({
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
      const response = result.response ? `, response=${result.response}` : '';
      this.logger.log(
        `[MAIL:smtp] ${kind} sent to ${message.to} (messageId=${result.messageId}${response}, attempts=${result.attempts})`,
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`[MAIL:smtp] failed to send ${kind} to ${message.to}: ${reason}`);
      throw error;
    }
  }

  async sendVerificationEmail(to: string, link: string): Promise<void> {
    await this.send('email-verification', verificationEmail(to, link));
  }

  async sendPasswordResetEmail(to: string, link: string): Promise<void> {
    await this.send('password-reset', passwordResetEmail(to, link));
  }
}
