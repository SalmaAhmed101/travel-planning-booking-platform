import type { Metadata } from 'next';
import { Building2, Plane, Plus, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { loadDashboardAirline } from '@/features/flights/airline-dashboard-data';
import { FlightSearchError } from '@/features/flights/FlightSearchError';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { requireRole } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Airline dashboard | Safarny',
  robots: { index: false, follow: false },
};

const primaryLink =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const secondaryLink =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border bg-surface px-4 py-2 text-sm font-medium text-primary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export default async function AirlineDashboardPage() {
  const session = await requireRole('AIRLINE_MODERATOR');
  const result = await loadDashboardAirline(session);
  if (result.kind === 'unauthenticated') redirect(loginHref(ROUTES.moderatorAirline));
  if (result.kind === 'forbidden') redirect(ROUTES.forbidden);

  return (
    <div className="min-w-0 space-y-5">
      <header className="rounded-2xl bg-petrol bg-linear-to-r from-petrol to-primary px-5 py-6 text-primary-foreground sm:px-7">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Airline dashboard</h1>
        {result.kind === 'success' && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <p className="min-w-0 wrap-break-word font-medium">
              {result.airline.name} · {result.airline.code}
            </p>
            <Badge>{result.airline.isActive ? 'Active airline' : 'Inactive airline'}</Badge>
          </div>
        )}
      </header>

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
      {result.kind === 'success' && (
        <>
          {!result.airline.isActive && (
            <Card role="status" padding="sm">
              <p className="text-sm text-muted">
                This airline is hidden from traveler search and booking.
              </p>
            </Card>
          )}
          <section className="space-y-3" aria-labelledby="airline-flights-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="airline-flights-title" className="text-xl font-semibold">
                Flights
              </h2>
              <Link
                href={ROUTES.moderatorAirlineFlightsNew}
                prefetch={false}
                className={primaryLink}
              >
                <Plus size={16} aria-hidden="true" /> Create flight
              </Link>
            </div>
            <Card role="status" className="flex items-start gap-3">
              <Plane size={20} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              <h3 className="font-semibold">Flight list unavailable</h3>
            </Card>
          </section>
          <nav aria-label="Airline management actions" className="flex flex-wrap gap-2">
            <Link href={ROUTES.moderatorAirlineProfile} prefetch={false} className={secondaryLink}>
              <Building2 size={16} aria-hidden="true" /> Airline profile
            </Link>
            <Link href={ROUTES.moderatorAirlinePolicies} prefetch={false} className={secondaryLink}>
              <ShieldCheck size={16} aria-hidden="true" /> Policy settings
            </Link>
          </nav>
        </>
      )}
    </div>
  );
}
