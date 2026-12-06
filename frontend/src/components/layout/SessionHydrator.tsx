// Owner: M1 (Req: GEN-14, ACC-19)
'use client';

import { useSession } from '@/lib/use-session';
import { SessionUser } from '@/lib/types';

export function SessionHydrator({ user }: { user: SessionUser }) {
  useSession(user);
  return null;
}
