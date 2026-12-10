import { serverFetch } from '@/lib/server-api';
import { guard } from './errors';

/**
 * Prefix added to every serverFetch path in M6's pages.
 * Open src/lib/server-api.ts: if it ALREADY prepends "/api" (or BACKEND_URL + "/api"), set this to ''.
 * apiFetch (browser) always needs "/api/..." because of the next.config rewrite.
 */
export const SERVER_API_PREFIX = '/api';

export function sget<T>(path: string, nextPath: string, opts?: { revalidate?: number; auth?: boolean }): Promise<T> {
  return guard(() => serverFetch<T>(`${SERVER_API_PREFIX}${path}`, opts), nextPath);
}
export function sgetRaw<T>(path: string, opts?: { revalidate?: number; auth?: boolean }): Promise<T> {
  return serverFetch<T>(`${SERVER_API_PREFIX}${path}`, opts);
}
