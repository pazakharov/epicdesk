import type { ConfigService } from '@nestjs/config';
import { LogMailTransport, SmtpTransport, type MailModuleOptions, type SmtpTransportOptions } from '@nestjs/mail';

export function smtpTransportOptions(config: ConfigService): SmtpTransportOptions {
  const port = config.get<number>('SMTP_PORT') ?? 587;
  // Неявный TLS на 465; STARTTLS (обязательно) на 587/2525.
  const secure = config.get<boolean | undefined>('SMTP_SECURE') ?? port === 465;
  return {
    host: config.get<string>('SMTP_HOST'),
    port,
    secure,
    startTls: 'required',
    auth: {
      user: config.get<string>('SMTP_USER') ?? '',
      pass: config.get<string>('SMTP_PASSWORD') ?? '',
    },
    pool: true,
    timeouts: { connect: '10s', greeting: '10s', command: '30s', data: '1m' },
  };
}

export function createMailOptions(config: ConfigService): MailModuleOptions {
  const from = config.get<string>('SMTP_FROM') ?? 'noreply@epicdesk.ru';
  if (config.get<string>('MAIL_TRANSPORT') !== 'smtp') {
    return { transport: new LogMailTransport(), from };
  }
  return { transport: new SmtpTransport(smtpTransportOptions(config)), from, retry: false };
}
