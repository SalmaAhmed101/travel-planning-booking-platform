// Owner: M7 (Req: GEN-01). No props (frozen slot).
'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/use-session';

function readCount(data: unknown): number {
  if (typeof data === 'number') return data;
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    const value = d.count ?? d.unreadCount ?? d.unread ?? d.total;
    if (typeof value === 'number') return value;
  }
  return 0;
}

export function NotificationBell() {
  const { user } = useSession();
  const userId = user?.id;
  const [count, setCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<unknown>('/api/notifications/unread-count');
      setCount(readCount(data));
    } catch {
      // keep the old number if the request fails
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    void load();
    const timer = setInterval(load, 60000);
    window.addEventListener('focus', load);
    window.addEventListener('notifications:changed', load);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', load);
      window.removeEventListener('notifications:changed', load);
    };
  }, [userId, load]);

  // guests have no notifications, so no bell (and no failing request)
  if (!user) return null;

  return (
    <Link
      href="/notifications"
      aria-label={
        count > 0 ? `Notifications, ${count} unread` : 'Notifications'
      }
      className="relative rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground"
    >
      <Bell className="h-4 w-4" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}