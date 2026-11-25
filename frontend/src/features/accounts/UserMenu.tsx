// Day-0 stub — Owner: M2 (Req: ACC-06, ACC-10)
'use client';

import Link from 'next/link';
import { useSession } from '@/lib/use-session';

export function UserMenu() {
  const { user, loading } = useSession();
  if (loading) return <span className="text-xs text-muted">...</span>;
  if (!user) {
    return (
      <Link href="/login" className="text-sm font-medium text-primary hover:underline">
        Sign in
      </Link>
    );
  }
  return (
    <Link href="/account" className="text-sm font-medium text-foreground">
      {user.fullName}
    </Link>
  );
}
