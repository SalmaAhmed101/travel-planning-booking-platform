import { redirect } from 'next/navigation';
import { serverFetch } from './server-api';
import { Role, SessionUser } from './types';

export async function getSession(): Promise<SessionUser | null> {
  try {
    return await serverFetch<SessionUser>('/api/auth/me', { auth: true });
  } catch {
    return null;
  }
}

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