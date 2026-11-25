import { loginHref } from './auth-redirect';

export interface FieldValidationDetail {
  property: string;
  constraints: Record<string, string>;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: FieldValidationDetail[];

  constructor(
    status: number,
    message: string,
    code?: string,
    details?: FieldValidationDetail[],
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type ApiFetchInit = RequestInit & {
  json?: unknown;
};

let refreshPromise: Promise<boolean> | null = null;

async function attemptTokenRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  init: ApiFetchInit = {},
  _retried = false,
): Promise<T> {
  const { json, headers: customHeaders, body, ...rest } = init;
  const headers = new Headers(customHeaders);

  let finalBody = body;
  if (json !== undefined) {
    headers.set('Content-Type', 'application/json');
    finalBody = JSON.stringify(json);
  }

  const res = await fetch(path, {
    ...rest,
    headers,
    body: finalBody,
    credentials: 'include',
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : await res.text().catch(() => null);

  if (!res.ok) {
    const code = payload?.code as string | undefined;
    const message =
      (Array.isArray(payload?.message)
        ? payload.message.join(', ')
        : payload?.message) ||
      res.statusText ||
      'Request failed';
    const details = payload?.details as FieldValidationDetail[] | undefined;

    if (
      res.status === 401 &&
      code === 'TOKEN_EXPIRED' &&
      !_retried &&
      path !== '/api/auth/refresh'
    ) {
      const refreshed = await attemptTokenRefresh();
      if (refreshed) {
        return apiFetch<T>(path, init, true);
      }
    }

    if (
      typeof window !== 'undefined' &&
      window.location.pathname !== '/login' &&
      path !== '/api/auth/me' &&
      res.status === 401 &&
      (code === 'SESSION_EXPIRED' || code === 'AUTH_REQUIRED')
    ) {
      window.location.assign(loginHref());
    }



    throw new ApiError(res.status, message, code, details);
  }

  return payload as T;
}