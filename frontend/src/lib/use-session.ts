'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from './api';
import { SessionUser } from './types';

let cachedUser: SessionUser | null | undefined = undefined;
const listeners = new Set<(u: SessionUser | null) => void>();

function publishUser(next: SessionUser | null) {
  cachedUser = next;
  listeners.forEach((fn) => fn(next));
}

export function useSession(initialUser?: SessionUser | null) {
  if (initialUser !== undefined && cachedUser === undefined) {
    cachedUser = initialUser;
  }

  const resolvedInitial =
    initialUser !== undefined ? initialUser : cachedUser;
  const hasKnownUser = resolvedInitial !== undefined;

  const [user, setUser] = useState<SessionUser | null>(
    resolvedInitial ?? null,
  );
  const [loading, setLoading] = useState<boolean>(!hasKnownUser);

  useEffect(() => {
    listeners.add(setUser);
    return () => {
      listeners.delete(setUser);
    };
  }, []);

  useEffect(() => {
    if (initialUser !== undefined) {
      publishUser(initialUser);
      setLoading(false);
    }
  }, [initialUser]);

  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: SessionUser }>('/api/auth/me');
      publishUser(res.user);
    } catch {
      publishUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasKnownUser) return;
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ user: SessionUser }>('/api/auth/me');
        if (active) publishUser(res.user);
      } catch {
        if (active) publishUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [hasKnownUser]);

  return { user, loading, refresh };
}