import { cookies } from 'next/headers';
import { ApiError, FieldValidationDetail } from './api';

export interface ServerFetchOptions {
  revalidate?: number;
  auth?: boolean;
  tags?: string[];
}

export async function serverFetch<T>(
  path: string,
  opts: ServerFetchOptions = {},
): Promise<T> {
  const backendUrl = process.env.BACKEND_URL || 'http://localhost:3000';
  const url = path.startsWith('http') ? path : `${backendUrl}${path}`;

  const isIsr = opts.revalidate !== undefined;
  const shouldForwardAuth = !isIsr && (opts.auth ?? true);

  const headers = new Headers();
  if (shouldForwardAuth) {
    const cookieStore = await cookies();
    const cookieHeader = cookieStore.toString();
    if (cookieHeader) {
      headers.set('cookie', cookieHeader);
    }
  }

  const fetchInit: RequestInit & {
    next?: { revalidate?: number; tags?: string[] };
  } = {
    headers,
  };

  if (isIsr) {
    fetchInit.next = {
      revalidate: opts.revalidate,
      ...(opts.tags ? { tags: opts.tags } : {}),
    };
  } else {
    fetchInit.cache = 'no-store';
  }

  const res = await fetch(url, fetchInit);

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
      'Server request failed';
    const details = payload?.details as FieldValidationDetail[] | undefined;
    throw new ApiError(res.status, message, code, details);
  }

  return payload as T;
}