export type OneTimeTokenState = 'ok' | 'used' | 'expired';

/** Проверяет одноразовый токен подтверждения email/сброса пароля: использованные токены отклоняются раньше, чем проверяется срок действия. */
export function evaluateOneTimeToken(
  token: { usedAt: Date | null; expiresAt: Date },
  now: Date,
): OneTimeTokenState {
  if (token.usedAt) return 'used';
  if (token.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'ok';
}

export interface RefreshState {
  tokenRevoked: boolean;
  sessionRevoked: boolean;
  sessionExpired: boolean;
}

export interface RefreshDecision {
  accept: boolean;
  /** Повторное использование уже ротированного токена отзывает всю сессию входа (семейство). */
  revokeFamily: boolean;
  /** Истёкшая активная сессия закрывается для поддержания порядка. */
  expireSession: boolean;
}

/**
 * Правила ротации refresh-токенов:
 * - уже отозванный токен, предъявленный при ещё активной сессии, означает повторное использование -> уничтожить семейство;
 * - отозванная или истёкшая сессия никогда не обновляется;
 * - иначе токен ротируется без продления абсолютного срока жизни сессии.
 */
export function decideRefresh(state: RefreshState): RefreshDecision {
  if (state.tokenRevoked) {
    return { accept: false, revokeFamily: !state.sessionRevoked, expireSession: false };
  }
  if (state.sessionRevoked) {
    return { accept: false, revokeFamily: false, expireSession: false };
  }
  if (state.sessionExpired) {
    return { accept: false, revokeFamily: false, expireSession: true };
  }
  return { accept: true, revokeFamily: false, expireSession: false };
}
