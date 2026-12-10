import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { AirlineProfileEditor } from '@/features/flights/AirlineProfileEditor';
import { FlightSearchError } from '@/features/flights/FlightSearchError';
import { loadDashboardAirline } from '@/features/flights/airline-dashboard-data';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { requireRole } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Airline profile | Safarny',
  robots: { index: false, follow: false },
};

export default async function AirlineProfilePage() {
  const user = await requireRole('AIRLINE_MODERATOR');
  const result = await loadDashboardAirline(user);
  if (result.kind === 'unauthenticated') redirect(loginHref(ROUTES.moderatorAirlineProfile));
  if (result.kind === 'forbidden') redirect(ROUTES.forbidden);

  return (
    <div className="min-w-0 space-y-5">
      <Link
        href={ROUTES.moderatorAirline}
        className="inline-flex min-h-10 items-center gap-2 rounded text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to dashboard
      </Link>
      <header className="rounded-2xl bg-petrol bg-linear-to-r from-petrol to-primary px-5 py-6 text-primary-foreground sm:px-7">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Airline profile</h1>
        <p className="mt-1 text-sm text-primary-foreground/85">
          Update the name, code, and logo travelers see.
        </p>
      </header>
      {result.kind === 'success' && (
        <AirlineProfileEditor key={result.airline.id} airline={result.airline} />
      )}
      {result.kind === 'unassigned' && (
        <Card role="status">
          <EmptyState
            title="No airline assigned"
            message="Ask an administrator to assign an airline to your moderator account."
          />
        </Card>
      )}
      {result.kind === 'missing' && (
        <Card role="status">
          <EmptyState
            title="Assigned airline unavailable"
            message="Ask an administrator to check your airline assignment."
          />
        </Card>
      )}
      {result.kind === 'error' && (
        <FlightSearchError message="The airline profile is temporarily unavailable." />
      )}
    </div>
  );
}
