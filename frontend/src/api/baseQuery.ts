import type { BaseQueryApi, BaseQueryFn, FetchArgs } from '@reduxjs/toolkit/query';
import { authActions } from '../store/authSlice';
import { toApiError, type ApiError } from './problems';
import { refreshSession } from './session';

const API_BASE = '/api/v1';

function readAccessToken(api: BaseQueryApi): string | null {
  const state = api.getState() as { auth?: { accessToken?: string | null } };
  return state.auth?.accessToken ?? null;
}

function isBodyInit(body: unknown): body is BodyInit {
  return (
    typeof body === 'string' ||
    body instanceof FormData ||
    body instanceof Blob ||
    body instanceof URLSearchParams ||
    body instanceof ArrayBuffer
  );
}

function apiPath(url: string): string {
  // Сгенерированные пути OpenAPI уже начинаются с /api/v1; держим базовый путь API в одном месте.
  return url.startsWith('/api/v1/') ? url.slice('/api/v1'.length) : url;
}

async function sendRequest(request: FetchArgs, token: string | null, signal: AbortSignal): Promise<Response> {
  const headers = new Headers((request.headers as HeadersInit | undefined) ?? undefined);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let body: BodyInit | undefined;
  if (request.body !== undefined) {
    if (isBodyInit(request.body)) {
      body = request.body;
    } else {
      if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
      body = JSON.stringify(request.body);
    }
  }

  return fetch(`${API_BASE}${apiPath(request.url ?? '')}`, {
    method: request.method ?? 'GET',
    headers,
    body,
    credentials: 'include',
    signal,
  });
}

async function readResponse(response: Response): Promise<{ ok: boolean; data?: unknown; error?: ApiError }> {
  if (response.status === 204) {
    return response.ok ? { ok: true, data: undefined } : { ok: false, error: toApiError(response.status, null) };
  }
  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (response.ok) return { ok: true, data: parsed };
  return { ok: false, error: toApiError(response.status, parsed) };
}

/**
 * Общий base query для RTK Query. Добавляет access-токен из памяти, обновляет его
 * один раз после 401 (одно общее обновление для параллельных вызовов в session.ts)
 * и повторяет исходный запрос один раз. Access-токены никогда не покидают память.
 */
export const baseQuery: BaseQueryFn<string | FetchArgs, unknown, ApiError> = async (
  args,
  api,
  _extraOptions,
) => {
  const request: FetchArgs = typeof args === 'string' ? { url: args } : args;
  const url = request.url ?? '';
  const isAuthEndpoint = apiPath(url).startsWith('/auth/');

  let token = readAccessToken(api);

  const execute = async (): Promise<{ response: Response; result: { ok: boolean; data?: unknown; error?: ApiError } }> => {
    try {
      const response = await sendRequest(request, token, api.signal);
      const result = await readResponse(response);
      return { response, result };
    } catch (error) {
      if (api.signal.aborted) {
        return {
          response: new Response(null, { status: 499 }),
          result: { ok: false, error: { status: 'FETCH_ERROR', code: 'ABORTED', message: 'Запрос отменён' } },
        };
      }
      const message =
        error instanceof Error && error.message
          ? `Не удалось подключиться к серверу: ${error.message}`
          : 'Не удалось подключиться к серверу';
      return {
        response: new Response(null, { status: 0 }),
        result: { ok: false, error: { status: 'FETCH_ERROR', code: 'NETWORK_ERROR', message } },
      };
    }
  };

  const first = await execute();
  if (first.result.ok) return { data: first.result.data };

  if (first.response.status === 401 && !isAuthEndpoint) {
    const refreshed = await refreshSession();
    if (refreshed.ok && refreshed.accessToken) {
      token = refreshed.accessToken;
      api.dispatch(authActions.accessTokenSet(refreshed.accessToken));
      if (refreshed.user) api.dispatch(authActions.userSet(refreshed.user));
      const retry = await execute();
      if (retry.result.ok) return { data: retry.result.data };
      if (retry.response.status === 401) api.dispatch(authActions.sessionExpired());
      return { error: retry.result.error ?? first.result.error! };
    }
    api.dispatch(authActions.sessionExpired());
  }

  return { error: first.result.error ?? toApiError(first.response.status || 500, null) };
};
