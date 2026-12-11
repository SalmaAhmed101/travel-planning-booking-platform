// Owner: M2 (Req: ACC-06, ACC-10) - header slot rendered by M1's Header
'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, KeyRound, LogOut, UserRound } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { useSession } from '@/lib/use-session';
import { useToast } from '@/components/ui/toast';
import {
  forgetSession,
  hasSessionHint,
  rememberSession,
  silentRefresh,
} from './session-refresh';

// one silent refresh attempt per page load (ACC-06)
let triedSilentRefresh = false;

const ROLE_LABELS: Record<string, string> = {
  REGISTERED_USER: 'Traveller',
  ADMIN: 'Administrator',
  AIRLINE_MODERATOR: 'Airline moderator',
  HOTEL_MODERATOR: 'Hotel moderator',
};

export function UserMenu() {
  const { user, loading, refresh } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // remember that this browser has a session, so it can be restored later
  useEffect(() => {
    if (user) rememberSession();
  }, [user]);

  // ACC-06: the access cookie expired but the session is still valid: restore it
  useEffect(() => {
    if (loading || user || triedSilentRefresh || !hasSessionHint()) return;
    if (pathname === '/login' || pathname === '/register') return; // the login form does it
    triedSilentRefresh = true;
    void silentRefresh().then(async (result) => {
      if (!result.ok) return;
      await refresh();
      router.refresh();
    });
  }, [loading, user, pathname, refresh, router]);

  // close on outside click and Escape
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (loading) {
    return (
      <span
        aria-hidden="true"
        className="h-8 w-20 animate-pulse rounded-lg bg-surface-muted"
      />
    );
  }

  if (!user) {
    if (pathname === '/login' || pathname === '/register') return null;
    return (
      <div className="flex items-center gap-1">
        <Link
          href="/login"
          // ACC-10: come back to this page after signing in. The target is read at click
          // time, so after a logout it is the page you are on now, not the previous user's page.
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            router.push(loginHref());
          }}
          className="rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-muted"
        >
          Sign in
        </Link>
        <Link
          href="/register"
          className="hidden h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary-hover sm:inline-flex"
        >
          Sign up
        </Link>
      </div>
    );
  }

  // ACC-06: revoke the refresh token on the server and clear the cookies
  const logout = async () => {
    setLoggingOut(true);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // the cookies are cleared by the server even when the session already expired
    }
    forgetSession();
    await refresh();
    setOpen(false);
    setLoggingOut(false);
    toast.success('You have been signed out.');
    router.replace('/');
    router.refresh();
  };

  const displayName = user.fullName?.trim() || 'Account';
  const initial = displayName.replace(/^\[[^\]]*\]\s*/, '').charAt(0) || 'A';

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-foreground hover:bg-surface-muted"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
          {initial.toUpperCase()}
        </span>
        <span className="hidden max-w-[10rem] truncate sm:inline">{displayName}</span>
        <ChevronDown className="h-4 w-4 text-muted" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-60 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
        >
          <div className="border-b border-border px-3 py-2">
            <p className="truncate text-sm font-semibold text-foreground">
              {user.fullName}
            </p>
            <p className="truncate text-xs text-muted">{user.email}</p>
            <p className="mt-1 text-xs font-medium text-primary">
              {ROLE_LABELS[user.role] ?? user.role}
            </p>
          </div>
          <Link
            role="menuitem"
            onClick={() => setOpen(false)}
            href="/account"
            className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-surface-muted"
          >
            <UserRound className="h-4 w-4 text-muted" />
            My account
          </Link>
          <Link
            role="menuitem"
            onClick={() => setOpen(false)}
            href="/change-password"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-surface-muted"
          >
            <KeyRound className="h-4 w-4 text-muted" />
            Change password
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={logout}
            disabled={loggingOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-danger/10 disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            {loggingOut ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      )}
    </div>
  );
}
