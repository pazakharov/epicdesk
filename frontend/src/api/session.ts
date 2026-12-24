export interface SessionUser {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  createdAt: string;
}

export interface RefreshOutcome {
  ok: boolean;
  accessToken?: string;
  user?: SessionUser;
}

let inFlightRefresh: Promise<RefreshOutcome> | null = null;

async function performRefresh(): Promise<RefreshOutcome> {
  try {
    const response = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return { ok: false };
    const data = (await response.json()) as { accessToken?: string; user?: SessionUser };
    if (!data.accessToken || !data.user) return { ok: false };
    return { ok: true, accessToken: data.accessToken, user: data.user };
  } catch {
    return { ok: false };
  }
}

/** Одновременные вызовы обновления используют один запрос POST /auth/refresh (single-flight). */
export function refreshSession(): Promise<RefreshOutcome> {
  if (!inFlightRefresh) {
    inFlightRefresh = performRefresh().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}
