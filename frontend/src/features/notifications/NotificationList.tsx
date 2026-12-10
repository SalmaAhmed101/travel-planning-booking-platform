// Owner: M7 (Req: GEN-01, GEN-03 n/a, GEN-04). Client list with mark-as-read.
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { ApiError, apiFetch } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/toast';
import {
  AppNotification,
  isUnread,
  notificationBody,
  notificationHref,
  notificationId,
  notificationTitle,
} from './notification-utils';

function announceChange() {
  window.dispatchEvent(new Event('notifications:changed'));
}

function formatWhen(value?: string): string {
  if (!value) return '';
  try {
    return format(new Date(value), 'dd MMM yyyy, HH:mm');
  } catch {
    return '';
  }
}

export function NotificationList({
  initialItems,
}: {
  initialItems: AppNotification[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState<AppNotification[]>(initialItems);
  const [busy, setBusy] = useState(false);

  const unreadCount = items.filter(isUnread).length;

  async function markRead(n: AppNotification): Promise<boolean> {
    const id = notificationId(n);
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setItems((list) =>
        list.map((item) =>
          notificationId(item) === id
            ? { ...item, isRead: true, read: true }
            : item,
        ),
      );
      return true;
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'Could not mark as read.',
      );
      return false;
    }
  }

  async function open(n: AppNotification) {
    if (isUnread(n)) {
      await markRead(n);
      announceChange();
    }
    const href = notificationHref(n);
    if (href) router.push(href);
  }

  async function markAll() {
    const unread = items.filter(isUnread);
    if (unread.length === 0) return;
    setBusy(true);
    const results = await Promise.all(unread.map(markRead));
    setBusy(false);
    announceChange();
    if (results.every(Boolean)) {
      toast.success('All notifications marked as read.');
    }
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="No notifications yet"
        message="When something happens with your bookings, posts or reports, it will show up here."
      />
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {unreadCount > 0
            ? `${unreadCount} unread on this page`
            : 'You are all caught up.'}
        </p>
        {unreadCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            onClick={markAll}
          >
            Mark all as read
          </Button>
        )}
      </div>

      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
        {items.map((n) => {
          const unread = isUnread(n);
          const body = notificationBody(n);
          const when = formatWhen(n.createdAt);
          return (
            <li key={notificationId(n)}>
              <button
                type="button"
                onClick={() => open(n)}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-muted ${
                  unread ? 'bg-primary/5' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
                    unread ? 'bg-primary' : 'bg-transparent'
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm ${
                      unread
                        ? 'font-semibold text-foreground'
                        : 'text-foreground/80'
                    }`}
                  >
                    {notificationTitle(n)}
                  </span>
                  {body && (
                    <span className="mt-0.5 block text-sm text-muted">
                      {body}
                    </span>
                  )}
                  {when && (
                    <time
                      suppressHydrationWarning
                      className="mt-1 block text-xs text-muted"
                    >
                      {when}
                    </time>
                  )}
                </span>
                {unread && <Badge variant="primary">New</Badge>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}