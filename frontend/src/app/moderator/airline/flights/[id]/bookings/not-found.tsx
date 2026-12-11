import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ROUTES } from '@/lib/nav';

export default function FlightBookingsNotFound() {
  return (
    <Card>
      <EmptyState
        title="Flight unavailable"
        message="The flight is unavailable within your airline assignment."
        action={
          <Link
            href={ROUTES.moderatorAirline}
            className="inline-flex min-h-10 items-center text-sm font-medium text-primary hover:underline"
          >
            Back to dashboard
          </Link>
        }
      />
    </Card>
  );
}
