import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { LogMailTransport, SmtpTransport, type Mailer } from '@nestjs/mail';
import { validateEnv } from '../src/config/env.js';
import { createMailOptions, smtpTransportOptions } from '../src/mail/mail-transport.factory.js';
import { SmtpMailAdapter } from '../src/mail/smtp-mail.adapter.js';

function configService(values: Record<string, unknown>): ConfigService {
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService;
}

const baseEnv = {
  JWT_ACCESS_SECRET: 'test-secret-at-least-16-chars',
};

describe('env config (mail)', () => {
  it('defaults to the log transport without SMTP credentials', () => {
    const env = validateEnv(baseEnv);
    expect(env.MAIL_TRANSPORT).toBe('log');
    expect(env.SMTP_PORT).toBe(2525);
    expect(env.SMTP_SECURE).toBeUndefined();
    expect(env.SMTP_FROM).toBe('noreply@epicdesk.ru');
  });

  it('requires SMTP_HOST, SMTP_USER and SMTP_PASSWORD when MAIL_TRANSPORT=smtp', () => {
    expect(() => validateEnv({ ...baseEnv, MAIL_TRANSPORT: 'smtp' })).toThrow(/SMTP_HOST.*SMTP_USER.*SMTP_PASSWORD/);
  });

  it('accepts smtp transport with credentials and explicit flags', () => {
    const env = validateEnv({
      ...baseEnv,
      MAIL_TRANSPORT: 'smtp',
      SMTP_HOST: 'connect.smtp.bz',
      SMTP_PORT: '2525 ',
      SMTP_SECURE: 'false',
      SMTP_USER: 'user@example.com',
      SMTP_PASSWORD: 'secret',
      SMTP_FROM: 'Task Board <noreply@epicdesk.ru>',
    });
    expect(env.MAIL_TRANSPORT).toBe('smtp');
    expect(env.SMTP_PORT).toBe(2525);
    expect(env.SMTP_SECURE).toBe(false);
    expect(env.SMTP_FROM).toBe('Task Board <noreply@epicdesk.ru>');
  });
});

describe('mail transport factory', () => {
  it('uses the official log transport and custom sender in log mode', () => {
    const options = createMailOptions(
      configService({ MAIL_TRANSPORT: 'log', SMTP_FROM: 'Task Board <noreply@epicdesk.ru>' }),
    );
    expect(options.transport).toBeInstanceOf(LogMailTransport);
    expect(options.from).toBe('Task Board <noreply@epicdesk.ru>');
  });

  it('builds @nestjs/mail SmtpTransport for MAIL_TRANSPORT=smtp with STARTTLS on 2525', () => {
    const values = {
      MAIL_TRANSPORT: 'smtp',
      SMTP_HOST: 'connect.smtp.bz',
      SMTP_PORT: 2525,
      SMTP_USER: 'user@example.com',
      SMTP_PASSWORD: 'secret',
    };
    const options = createMailOptions(configService(values));
    expect(options.transport).toBeInstanceOf(SmtpTransport);
    expect(options.from).toBe('noreply@epicdesk.ru');
    expect(options.retry).toBe(false);
    expect(smtpTransportOptions(configService(values))).toMatchObject({
      host: 'connect.smtp.bz',
      port: 2525,
      secure: false,
      startTls: 'required',
      auth: { user: 'user@example.com', pass: 'secret' },
      pool: true,
    });
  });

  it('uses implicit TLS on port 465 unless SMTP_SECURE overrides it', () => {
    const base = { SMTP_HOST: 'connect.smtp.bz', SMTP_USER: 'u', SMTP_PASSWORD: 'p' };
    expect(smtpTransportOptions(configService({ ...base, SMTP_PORT: 465 }))).toMatchObject({
      port: 465,
      secure: true,
    });
    expect(
      smtpTransportOptions(configService({ ...base, SMTP_PORT: 2525, SMTP_SECURE: false })),
    ).toMatchObject({ port: 2525, secure: false });
  });
});

describe('SmtpMailAdapter', () => {
  it('sends verification text via Mailer and returns nothing on success', async () => {
    const send = vi.fn().mockResolvedValue({ messageId: '<msg-1@epicdesk.ru>', response: '250 OK', attempts: 1 });
    const adapter = new SmtpMailAdapter({ send } as unknown as Mailer);

    await adapter.sendVerificationEmail('user@example.com', 'https://epicdesk.ru/verify-email?token=t');

    expect(send).toHaveBeenCalledWith({
      to: 'user@example.com',
      subject: expect.stringContaining('Подтверждение почты'),
      text: expect.stringContaining('https://epicdesk.ru/verify-email?token=t'),
    });
  });

  it('sends password reset text via Mailer', async () => {
    const send = vi.fn().mockResolvedValue({ messageId: '<msg-2@epicdesk.ru>', attempts: 1 });
    const adapter = new SmtpMailAdapter({ send } as unknown as Mailer);

    await adapter.sendPasswordResetEmail('user@example.com', 'https://epicdesk.ru/reset-password?token=t');

    expect(send).toHaveBeenCalledWith({
      to: 'user@example.com',
      subject: expect.stringContaining('Сброс пароля'),
      text: expect.stringContaining('https://epicdesk.ru/reset-password?token=t'),
    });
  });

  it('propagates SMTP failures', async () => {
    const send = vi.fn().mockRejectedValue(new Error('535 Authentication failed'));
    const adapter = new SmtpMailAdapter({ send } as unknown as Mailer);

    await expect(
      adapter.sendPasswordResetEmail('user@example.com', 'https://epicdesk.ru/reset-password?token=t'),
    ).rejects.toThrow('535 Authentication failed');
  });
});
