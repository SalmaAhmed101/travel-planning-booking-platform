// Owner: M1 (Req: ACC-19)
'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { apiFetch } from './api';
import { SessionUser } from './types';

interface SessionSnapshot {
  user: SessionUser | null;
  loading: boolean;
  initialized: boolean;
}

const SERVER_SNAPSHOT: SessionSnapshot = {
  user: null,
  loading: true,
  initialized: false,
};

let browserSnapshot: SessionSnapshot = {
  user: null,
  loading: true,
  initialized: false,
};

const listeners = new Set<() => void>();
let inFlightFetch: Promise<void> | null = null;

function emitChange() {
  listeners.forEach((listener) => listener());
}

function setBrowserSnapshot(next: SessionSnapshot) {
  if (typeof window === 'undefined') return;
  browserSnapshot = next;
  emitChange();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getClientSnapshot(): SessionSnapshot {
  return browserSnapshot;
}

function getServerSnapshot(): SessionSnapshot {
  return SERVER_SNAPSHOT;
}

async function fetchAndPublishSession(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (inFlightFetch) return inFlightFetch;

  inFlightFetch = (async () => {
    try {
      const res = await apiFetch<{ user: SessionUser }>('/api/auth/me');
      setBrowserSnapshot({
        user: res.user,
        loading: false,
        initialized: true,
      });
    } catch {
      setBrowserSnapshot({
        user: null,
        loading: false,
        initialized: true,
      });
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

export function useSession(initialUser?: SessionUser | null) {
  const snapshot = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    if (initialUser !== undefined) {
      setBrowserSnapshot({
        user: initialUser,
        loading: false,
        initialized: true,
      });
      return;
    }

    if (!browserSnapshot.initialized) {
      void fetchAndPublishSession();
    }
  }, [initialUser]);

  const refresh = useCallback(async () => {
    setBrowserSnapshot({
      user: browserSnapshot.user,
      loading: true,
      initialized: browserSnapshot.initialized,
    });
    await fetchAndPublishSession();
  }, []);

  if (initialUser !== undefined && !snapshot.initialized) {
    return { user: initialUser, loading: false, refresh };
  }

  return {
    user: snapshot.user,
    loading: snapshot.loading,
    refresh,
  };
}
