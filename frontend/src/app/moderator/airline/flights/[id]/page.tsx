import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { FlightManagement } from '@/features/flights/FlightManagement';
import { FlightSearchError } from '@/features/flights/FlightSearchError';
import { loadFlightDetails } from '@/features/flights/details-data';
import { loadAirports } from '@/features/flights/search-data';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { requireRole } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Manage flight | Safarny',
  robots: { index: false, follow: false },
};

export default async function ManageFlightPage({
  params,
}: PageProps<'/moderator/airline/flights/[id]'>) {
  const user = await requireRole('AIRLINE_MODERATOR');
  if (user.providerType !== 'airline' || !user.providerId) redirect(ROUTES.forbidden);

  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();

  const result = await loadFlightDetails(id.toLowerCase());
  if (result.kind === 'unauthenticated')
    redirect(loginHref(ROUTES.moderatorAirlineFlightDetail(id)));
  if (result.kind === 'forbidden') redirect(ROUTES.forbidden);
  if (result.kind === 'unavailable') notFound();
  if (result.kind === 'success' && result.flight.airlineId !== user.providerId.toLowerCase())
    redirect(ROUTES.forbidden);

  const directory =
    result.kind === 'success' && result.flight.status === 'SCHEDULED'
      ? await loadAirports()
      : undefined;
  return (
    <div className="min-w-0 space-y-4">
      <Link
        href={ROUTES.moderatorAirline}
        className="inline-flex min-h-10 items-center gap-2 rounded text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to dashboard
      </Link>
      {result.kind === 'success' ? (
        <FlightManagement
          key={result.flight.id}
          initial={result.flight}
          airports={directory?.airports ?? []}
          airportError={directory?.error}
        />
      ) : (
        <FlightSearchError message="Flight details could not be loaded. Try again." />
      )}
    </div>
  );
}
