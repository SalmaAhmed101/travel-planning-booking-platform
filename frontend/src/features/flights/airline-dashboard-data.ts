import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import type { SessionUser } from '@/lib/types';

type AirlineAssignment = Pick<SessionUser, 'providerType' | 'providerId'>;

export interface AirlineProfile {
  id: string;
  name: string;
  code: string;
  logoUrl: string | null;
  isActive: boolean;
}

export async function loadDashboardAirline(session: AirlineAssignment) {
  const { providerType, providerId } = session;
  if (providerType !== 'airline' || !providerId || !/^[0-9a-f]{24}$/i.test(providerId)) {
    return { kind: 'unassigned' as const };
  }

  const id = providerId.toLowerCase();
  try {
    const airline = await serverFetch<AirlineProfile>(`/api/airlines/${id}`, { auth: true });
    if (airline?.id === id) return { kind: 'success' as const, airline };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) return { kind: 'unauthenticated' as const };
      if (error.status === 403) return { kind: 'forbidden' as const };
      if (error.status === 404) return { kind: 'missing' as const };
    }
  }
  return { kind: 'error' as const };
}
