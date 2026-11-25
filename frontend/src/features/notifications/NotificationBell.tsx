// Day-0 stub — Owner: M7 (Req: GEN-01)
'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';

export function NotificationBell() {
  return (
    <Link
      href="/notifications"
      aria-label="Notifications"
      className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground"
    >
      <Bell className="h-4 w-4" />
    </Link>
  );
}