import { notFound, redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth-redirect';

type Err = { status?: number; message?: string; details?: { property: string; constraints: Record<string, string> }[] };

export function errMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const err = e as Err;
  const first = err?.details?.[0];
  if (first) return Object.values(first.constraints ?? {})[0] ?? err.message ?? fallback;
  return err?.message || fallback;
}
export const statusOf = (e: unknown): number => (e as Err)?.status ?? 0;

/**
 * Server-side guard: run a serverFetch and turn 401/403/404 into the right redirect
 * (ACC-11, GEN-13). Any other error is rethrown so error.tsx shows ErrorState + retry.
 */
export async function guard<T>(fn: () => Promise<T>, nextPath: string): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const s = statusOf(e);
    if (s === 401) redirect(loginHref(nextPath));
    if (s === 403) redirect('/forbidden');
    if (s === 404) notFound();
    throw e;
  }
}
