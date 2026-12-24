import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  buildPasswordResetLink,
  buildVerificationLink,
  passwordResetEmail,
  verificationEmail,
} from './mail.templates.js';
import type { MailMessage, MailPort } from './mail.port.js';

@Injectable()
export class LogMailAdapter implements MailPort {
  private readonly logger = new Logger('Mail');

  constructor(private readonly config: ConfigService) {}

  private publicUrl(): string {
    return this.config.get<string>('APP_PUBLIC_URL') ?? 'http://localhost:5173';
  }

  private write(kind: string, message: MailMessage): void {
    this.logger.log(
      `[MAIL:log] ${JSON.stringify({
        kind,
        to: message.to,
        subject: message.subject,
        text: message.text,
      })}`,
    );
  }

  async sendVerificationEmail(to: string, link: string): Promise<void> {
    this.write('email-verification', verificationEmail(to, link));
  }

  async sendPasswordResetEmail(to: string, link: string): Promise<void> {
    this.write('password-reset', passwordResetEmail(to, link));
  }

  linksFor(token: string): { verification: string; reset: string } {
    return {
      verification: buildVerificationLink(this.publicUrl(), token),
      reset: buildPasswordResetLink(this.publicUrl(), token),
    };
  }
}
