// Owner: M2 (Req: ACC-06, ACC-10)
// Keeps a signed-in user signed in after the 15-minute access cookie expires.
// The refresh cookie is httpOnly and only sent to /api/auth, so the browser
// cannot see it: we remember in localStorage that this browser had a session
// and only then try POST /api/auth/refresh (guests never call it).
import { useSyncExternalStore } from 'react';

const HINT_KEY = 'safarny.hasSession';
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

export function rememberSession(): void {
  try {
    if (localStorage.getItem(HINT_KEY) === '1') return;
    localStorage.setItem(HINT_KEY, '1');
    notify();
  } catch {
    // storage blocked: we just never try a silent refresh
  }
}

export function forgetSession(): void {
  try {
    if (localStorage.getItem(HINT_KEY) === null) return;
    localStorage.removeItem(HINT_KEY);
    notify();
  } catch {
    // ignore
  }
}

export function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True in the browser when this browser had a session (false during SSR). */
export function useSessionHint(): boolean {
  return useSyncExternalStore(subscribe, hasSessionHint, () => false);
}

export type SilentRefreshResult =
  | { ok: true }
  | { ok: false; code?: string; message?: string };

let inFlight: Promise<SilentRefreshResult> | null = null;

/**
 * One refresh at a time: the backend rotates the refresh token, so a second
 * parallel call would fail and clear the cookies.
 */
export function silentRefresh(): Promise<SilentRefreshResult> {
  if (!inFlight) {
    inFlight = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (res): Promise<SilentRefreshResult> => {
        if (res.ok) return { ok: true };
        const body = await res.json().catch(() => null);
        forgetSession(); // the backend cleared the cookies: the session is over
        return { ok: false, code: body?.code, message: body?.message };
      })
      .catch((): SilentRefreshResult => ({ ok: false }))
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}
