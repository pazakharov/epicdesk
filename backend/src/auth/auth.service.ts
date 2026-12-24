import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { normalizeEmail, randomToken, sha256Hex } from '../common/crypto.js';
import { addSeconds } from '../common/duration.js';
import { badRequest, conflict, forbidden, unauthorized } from '../common/exceptions.js';
import { DB, type DbConn } from '../db/db.module.js';
import {
  authSessions,
  emailVerificationTokens,
  passwordResetTokens,
  refreshTokens,
  users,
} from '../db/schema.js';
import { MAIL_PORT, type MailPort } from '../mail/mail.port.js';
import { buildPasswordResetLink, buildVerificationLink } from '../mail/mail.templates.js';
import { decideRefresh, evaluateOneTimeToken } from './auth.rules.js';

type UserRow = typeof users.$inferSelect;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: UserRow;
}

const EMAIL_TOKEN_TTL_SECONDS = 24 * 60 * 60;
const PASSWORD_RESET_TTL_SECONDS = 60 * 60;

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: DbConn,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @Inject(MAIL_PORT) private readonly mail: MailPort,
  ) {}

  private accessTtlSeconds(): number {
    return this.parseTtl('ACCESS_TOKEN_TTL', '15m');
  }

  private sessionTtlSeconds(): number {
    return this.parseTtl('REFRESH_SESSION_TTL', '24h');
  }

  private parseTtl(key: string, fallback: string): number {
    const raw = this.config.get<string>(key) ?? fallback;
    const match = /^(\d+)([smhd])$/.exec(raw.trim());
    if (match) {
      const unit = { s: 1, m: 60, h: 3600, d: 86400 }[match[2] as 's' | 'm' | 'h' | 'd'];
      return Number(match[1]) * unit;
    }
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : key === 'ACCESS_TOKEN_TTL' ? 900 : 86400;
  }

  private publicUrl(): string {
    return this.config.get<string>('APP_PUBLIC_URL') ?? 'http://localhost:5173';
  }

  private async signAccessToken(userId: string): Promise<string> {
    return this.jwt.signAsync({ sub: userId }, { expiresIn: this.accessTtlSeconds(), algorithm: 'HS256' });
  }

  private validatePasswordPair(password: string, confirm: string): void {
    if (password !== confirm) {
      throw badRequest('VALIDATION_ERROR', 'Проверьте заполненные поля', [
        { field: 'passwordConfirm', message: 'Пароли не совпадают' },
      ]);
    }
  }

  async register(dto: { email: string; password: string; passwordConfirm: string }): Promise<{ message: string; email: string }> {
    this.validatePasswordPair(dto.password, dto.passwordConfirm);
    const email = normalizeEmail(dto.email);
    const [existing] = await this.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) throw conflict('EMAIL_TAKEN', 'Пользователь с такой почтой уже зарегистрирован');

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    const rawToken = randomToken(32);
    const tokenHash = sha256Hex(rawToken);
    const now = new Date();

    try {
      await this.db.transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({ email, passwordHash })
          .returning({ id: users.id });
        await tx.insert(emailVerificationTokens).values({
          userId: user.id,
          tokenHash,
          expiresAt: addSeconds(now, EMAIL_TOKEN_TTL_SECONDS),
        });
      });
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === '23505') throw conflict('EMAIL_TAKEN', 'Пользователь с такой почтой уже зарегистрирован');
      throw error;
    }

    const link = buildVerificationLink(this.publicUrl(), rawToken);
    await this.mail.sendVerificationEmail(email, link);
    return {
      message: 'Регистрация завершена. Подтвердите почту по ссылке из письма.',
      email,
    };
  }

  async verifyEmail(rawToken: string): Promise<{ message: string }> {
    const tokenHash = sha256Hex(rawToken);
    const now = new Date();
    const outcome = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ token: emailVerificationTokens, user: users })
        .from(emailVerificationTokens)
        .innerJoin(users, eq(users.id, emailVerificationTokens.userId))
        .where(eq(emailVerificationTokens.tokenHash, tokenHash))
        .limit(1)
        .for('update');
      if (!row) return 'invalid' as const;
      const tokenState = evaluateOneTimeToken(row.token, now);
      if (tokenState === 'used') return 'invalid' as const;
      if (tokenState === 'expired') return 'expired' as const;

      await tx.update(emailVerificationTokens).set({ usedAt: now }).where(eq(emailVerificationTokens.id, row.token.id));
      await tx
        .update(emailVerificationTokens)
        .set({ usedAt: now })
        .where(and(eq(emailVerificationTokens.userId, row.user.id), isNull(emailVerificationTokens.usedAt)));
      if (!row.user.emailVerifiedAt) {
        await tx.update(users).set({ emailVerifiedAt: now, updatedAt: now }).where(eq(users.id, row.user.id));
      }
      return 'ok' as const;
    });

    if (outcome === 'invalid') {
      throw badRequest('EMAIL_TOKEN_INVALID', 'Ссылка подтверждения недействительна или уже использована');
    }
    if (outcome === 'expired') {
      throw badRequest('EMAIL_TOKEN_EXPIRED', 'Срок действия ссылки подтверждения истёк. Запросите новое письмо.');
    }
    return { message: 'Почта подтверждена. Теперь можно войти.' };
  }

  async resendVerification(rawEmail: string): Promise<{ message: string }> {
    const email = normalizeEmail(rawEmail);
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    if (user && !user.emailVerifiedAt) {
      const rawToken = randomToken(32);
      const now = new Date();
      await this.db.transaction(async (tx) => {
        await tx
          .update(emailVerificationTokens)
          .set({ usedAt: now })
          .where(and(eq(emailVerificationTokens.userId, user.id), isNull(emailVerificationTokens.usedAt)));
        await tx.insert(emailVerificationTokens).values({
          userId: user.id,
          tokenHash: sha256Hex(rawToken),
          expiresAt: addSeconds(now, EMAIL_TOKEN_TTL_SECONDS),
        });
      });
      await this.mail.sendVerificationEmail(email, buildVerificationLink(this.publicUrl(), rawToken));
    }
    return { message: 'Если адрес зарегистрирован и ещё не подтверждён, мы отправили новое письмо.' };
  }

  async login(dto: { email: string; password: string }): Promise<AuthTokens> {
    const email = normalizeEmail(dto.email);
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user) throw unauthorized('INVALID_CREDENTIALS', 'Неверная почта или пароль');

    let validPassword: boolean;
    try {
      validPassword = await argon2.verify(user.passwordHash, dto.password);
    } catch {
      validPassword = false;
    }
    if (!validPassword) throw unauthorized('INVALID_CREDENTIALS', 'Неверная почта или пароль');
    if (!user.emailVerifiedAt) {
      throw forbidden('EMAIL_NOT_VERIFIED', 'Подтвердите электронную почту перед входом');
    }

    const now = new Date();
    const expiresAt = addSeconds(now, this.sessionTtlSeconds());
    const rawRefresh = randomToken(32);
    await this.db.transaction(async (tx) => {
      const [session] = await tx
        .insert(authSessions)
        .values({ userId: user.id, expiresAt })
        .returning({ id: authSessions.id });
      await tx.insert(refreshTokens).values({
        sessionId: session.id,
        tokenHash: sha256Hex(rawRefresh),
        createdAt: now,
      });
    });

    const accessToken = await this.signAccessToken(user.id);
    return { accessToken, refreshToken: rawRefresh, refreshExpiresAt: expiresAt, user };
  }

  async refresh(rawRefresh: string | undefined): Promise<AuthTokens> {
    if (!rawRefresh) throw unauthorized('INVALID_REFRESH_TOKEN', 'Refresh-токен отсутствует');

    const tokenHash = sha256Hex(rawRefresh);
    const now = new Date();
    const outcome = await this.db.transaction(async (tx) => {
      const [token] = await tx
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, tokenHash))
        .limit(1)
        .for('update');
      if (!token) return { ok: false as const };

      const [session] = await tx
        .select()
        .from(authSessions)
        .where(eq(authSessions.id, token.sessionId))
        .limit(1)
        .for('update');
      if (!session) return { ok: false as const };

      const decision = decideRefresh({
        tokenRevoked: Boolean(token.revokedAt),
        sessionRevoked: Boolean(session.revokedAt),
        sessionExpired: session.expiresAt.getTime() <= now.getTime(),
      });
      if (!decision.accept) {
        if (decision.revokeFamily) {
          await tx.update(authSessions).set({ revokedAt: now }).where(eq(authSessions.id, session.id));
          await tx
            .update(refreshTokens)
            .set({ revokedAt: now })
            .where(and(eq(refreshTokens.sessionId, session.id), isNull(refreshTokens.revokedAt)));
        } else if (decision.expireSession) {
          await tx.update(authSessions).set({ revokedAt: now }).where(eq(authSessions.id, session.id));
        }
        return { ok: false as const };
      }

      const [user] = await tx.select().from(users).where(eq(users.id, session.userId)).limit(1);
      if (!user || !user.emailVerifiedAt) return { ok: false as const };

      const newRawRefresh = randomToken(32);
      await tx.update(refreshTokens).set({ revokedAt: now }).where(eq(refreshTokens.id, token.id));
      await tx.insert(refreshTokens).values({
        sessionId: session.id,
        parentTokenId: token.id,
        tokenHash: sha256Hex(newRawRefresh),
        createdAt: now,
      });
      return {
        ok: true as const,
        user,
        rawRefresh: newRawRefresh,
        expiresAt: session.expiresAt,
      };
    });

    if (!outcome.ok) {
      throw unauthorized('INVALID_REFRESH_TOKEN', 'Сессия входа истекла или была отозвана. Войдите снова.');
    }
    const accessToken = await this.signAccessToken(outcome.user.id);
    return {
      accessToken,
      refreshToken: outcome.rawRefresh,
      refreshExpiresAt: outcome.expiresAt,
      user: outcome.user,
    };
  }

  async logout(rawRefresh: string | undefined): Promise<void> {
    if (!rawRefresh) return;
    const tokenHash = sha256Hex(rawRefresh);
    const now = new Date();
    await this.db.transaction(async (tx) => {
      const [token] = await tx
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, tokenHash))
        .limit(1)
        .for('update');
      if (!token) return;
      await tx.update(authSessions).set({ revokedAt: now }).where(eq(authSessions.id, token.sessionId));
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.sessionId, token.sessionId), isNull(refreshTokens.revokedAt)));
    });
  }

  async requestPasswordReset(rawEmail: string): Promise<{ message: string }> {
    const email = normalizeEmail(rawEmail);
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    if (user) {
      const rawToken = randomToken(32);
      const now = new Date();
      await this.db.transaction(async (tx) => {
        await tx
          .update(passwordResetTokens)
          .set({ usedAt: now })
          .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));
        await tx.insert(passwordResetTokens).values({
          userId: user.id,
          tokenHash: sha256Hex(rawToken),
          expiresAt: addSeconds(now, PASSWORD_RESET_TTL_SECONDS),
        });
      });
      await this.mail.sendPasswordResetEmail(email, buildPasswordResetLink(this.publicUrl(), rawToken));
    }
    return {
      message: 'Если адрес зарегистрирован, мы отправили письмо со ссылкой для сброса пароля.',
    };
  }

  async confirmPasswordReset(dto: { token: string; password: string; passwordConfirm: string }): Promise<{ message: string }> {
    this.validatePasswordPair(dto.password, dto.passwordConfirm);
    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    const tokenHash = sha256Hex(dto.token);
    const now = new Date();

    const outcome = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ token: passwordResetTokens, user: users })
        .from(passwordResetTokens)
        .innerJoin(users, eq(users.id, passwordResetTokens.userId))
        .where(eq(passwordResetTokens.tokenHash, tokenHash))
        .limit(1)
        .for('update');
      if (!row) return 'invalid' as const;
      const tokenState = evaluateOneTimeToken(row.token, now);
      if (tokenState === 'used') return 'invalid' as const;
      if (tokenState === 'expired') return 'expired' as const;

      await tx.update(passwordResetTokens).set({ usedAt: now }).where(eq(passwordResetTokens.id, row.token.id));
      await tx.update(users).set({ passwordHash, updatedAt: now }).where(eq(users.id, row.user.id));
      await tx
        .update(authSessions)
        .set({ revokedAt: now })
        .where(and(eq(authSessions.userId, row.user.id), isNull(authSessions.revokedAt)));

      const sessionIds = tx
        .select({ id: authSessions.id })
        .from(authSessions)
        .where(eq(authSessions.userId, row.user.id));
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(inArray(refreshTokens.sessionId, sessionIds), isNull(refreshTokens.revokedAt)));
      return 'ok' as const;
    });

    if (outcome === 'invalid') {
      throw badRequest('RESET_TOKEN_INVALID', 'Ссылка сброса пароля недействительна или уже использована');
    }
    if (outcome === 'expired') {
      throw badRequest('RESET_TOKEN_EXPIRED', 'Срок действия ссылки сброса пароля истёк');
    }
    return { message: 'Пароль изменён. Все активные сессии входа завершены, войдите с новым паролем.' };
  }
}
