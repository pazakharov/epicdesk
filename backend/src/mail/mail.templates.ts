import type { MailMessage } from './mail.port.js';

export function buildVerificationLink(publicUrl: string, token: string): string {
  return `${publicUrl.replace(/\/+$/, '')}/verify-email?token=${encodeURIComponent(token)}`;
}

export function buildPasswordResetLink(publicUrl: string, token: string): string {
  return `${publicUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}`;
}

export function verificationEmail(to: string, link: string): MailMessage {
  return {
    to,
    subject: 'Подтверждение почты в системе постановки задач',
    text: [
      'Здравствуйте!',
      '',
      'Вы зарегистрировались в системе постановки задач. Чтобы подтвердить почту и получить возможность входить, перейдите по ссылке:',
      link,
      '',
      'Ссылка действует 24 часа. Если вы не регистрировались, просто проигнорируйте это письмо.',
    ].join('\n'),
  };
}

export function passwordResetEmail(to: string, link: string): MailMessage {
  return {
    to,
    subject: 'Сброс пароля в системе постановки задач',
    text: [
      'Здравствуйте!',
      '',
      'Поступил запрос на сброс пароля. Чтобы задать новый пароль, перейдите по ссылке:',
      link,
      '',
      'Ссылка действует 1 час и может быть использована только один раз. Если запрос отправляли не вы, проигнорируйте письмо.',
    ].join('\n'),
  };
}
