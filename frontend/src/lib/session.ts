// Owner: M1 (Req: ACC-11, ACC-19)
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { serverFetch } from './server-api';
import { Role, SessionUser } from './types';

export const getSession = cache(async (): Promise<SessionUser | null> => {
  try {
    const res = await serverFetch<{ user: SessionUser }>('/api/auth/me', {
      auth: true,
    });
    return res.user;
  } catch {
    return null;
  }
});

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await getSession();
  if (!user) {
    redirect('/login');
  }
  if (roles.length > 0 && !roles.includes(user.role)) {
    redirect('/forbidden');
  }
  return user;
}
