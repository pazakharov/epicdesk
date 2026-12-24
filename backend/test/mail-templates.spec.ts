import { describe, expect, it } from 'vitest';
import {
  buildPasswordResetLink,
  buildVerificationLink,
  passwordResetEmail,
  verificationEmail,
} from '../src/mail/mail.templates.js';

describe('mail templates', () => {
  it('builds verification links from APP_PUBLIC_URL without a double slash', () => {
    expect(buildVerificationLink('http://localhost:5173/', 'abc_123')).toBe(
      'http://localhost:5173/verify-email?token=abc_123',
    );
    expect(buildVerificationLink('https://tasks.example', 'a+b/c=')).toBe(
      'https://tasks.example/verify-email?token=a%2Bb%2Fc%3D',
    );
  });

  it('builds password reset links from APP_PUBLIC_URL', () => {
    expect(buildPasswordResetLink('http://localhost:5173/', 'reset-token')).toBe(
      'http://localhost:5173/reset-password?token=reset-token',
    );
  });

  it('includes the verification link, recipient and 24h validity note', () => {
    const link = 'http://localhost:5173/verify-email?token=t';
    const message = verificationEmail('user@example.com', link);
    expect(message.to).toBe('user@example.com');
    expect(message.subject).toContain('Подтверждение почты');
    expect(message.text).toContain(link);
    expect(message.text).toContain('24 часа');
  });

  it('includes the reset link, recipient and one-time 1h validity note', () => {
    const link = 'http://localhost:5173/reset-password?token=t';
    const message = passwordResetEmail('user@example.com', link);
    expect(message.to).toBe('user@example.com');
    expect(message.subject).toContain('Сброс пароля');
    expect(message.text).toContain(link);
    expect(message.text).toContain('1 час');
    expect(message.text).toContain('только один раз');
  });
});
