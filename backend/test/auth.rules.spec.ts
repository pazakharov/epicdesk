import { describe, expect, it } from 'vitest';
import { decideRefresh, evaluateOneTimeToken } from '../src/auth/auth.rules.js';
import { addSeconds, parseDurationSeconds } from '../src/common/duration.js';

const NOW = new Date('2026-12-20T12:00:00.000Z');

describe('one-time email and password reset tokens', () => {
  it('accepts an unused token before its expiry', () => {
    expect(evaluateOneTimeToken({ usedAt: null, expiresAt: new Date(NOW.getTime() + 1000) }, NOW)).toBe('ok');
  });

  it('rejects a used token even if it has not expired', () => {
    expect(evaluateOneTimeToken({ usedAt: new Date(NOW.getTime() - 1000), expiresAt: new Date(NOW.getTime() + 1000) }, NOW)).toBe('used');
  });

  it('treats the exact expiry boundary and past expiry as expired', () => {
    expect(evaluateOneTimeToken({ usedAt: null, expiresAt: NOW }, NOW)).toBe('expired');
    expect(evaluateOneTimeToken({ usedAt: null, expiresAt: new Date(NOW.getTime() - 1) }, NOW)).toBe('expired');
  });
});

describe('refresh token rotation and reuse detection', () => {
  it('accepts a fresh token for an active, non-expired session', () => {
    expect(decideRefresh({ tokenRevoked: false, sessionRevoked: false, sessionExpired: false })).toEqual({
      accept: true,
      revokeFamily: false,
      expireSession: false,
    });
  });

  it('detects reuse of an already rotated token and revokes the whole session family', () => {
    expect(decideRefresh({ tokenRevoked: true, sessionRevoked: false, sessionExpired: false })).toEqual({
      accept: false,
      revokeFamily: true,
      expireSession: false,
    });
  });

  it('does not re-revoke a family when the session is already revoked', () => {
    expect(decideRefresh({ tokenRevoked: true, sessionRevoked: true, sessionExpired: false })).toEqual({
      accept: false,
      revokeFamily: false,
      expireSession: false,
    });
  });

  it('rejects an active token of a revoked session (logout / password reset)', () => {
    expect(decideRefresh({ tokenRevoked: false, sessionRevoked: true, sessionExpired: false })).toEqual({
      accept: false,
      revokeFamily: false,
      expireSession: false,
    });
  });

  it('rejects refresh after the absolute 24h session expiry and closes the session', () => {
    expect(decideRefresh({ tokenRevoked: false, sessionRevoked: false, sessionExpired: true })).toEqual({
      accept: false,
      revokeFamily: false,
      expireSession: true,
    });
  });
});

describe('duration helpers used by token/session TTL config', () => {
  it('parses minutes, hours and seconds', () => {
    expect(parseDurationSeconds('15m')).toBe(900);
    expect(parseDurationSeconds('24h')).toBe(86_400);
    expect(parseDurationSeconds('30s')).toBe(30);
    expect(parseDurationSeconds('3600')).toBe(3600);
  });

  it('rejects malformed durations', () => {
    expect(() => parseDurationSeconds('15 minutes')).toThrow(/Invalid/);
    expect(() => parseDurationSeconds('0h')).toThrow(/Invalid/);
    expect(() => parseDurationSeconds('')).toThrow(/Invalid/);
  });

  it('adds seconds to an absolute date', () => {
    expect(addSeconds(NOW, 900).toISOString()).toBe('2026-12-20T12:15:00.000Z');
  });
});
