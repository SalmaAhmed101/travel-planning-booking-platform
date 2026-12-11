import React from 'react';
import { redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { getSession } from '@/lib/session';
import { ChangeFlightClient } from '@/features/bookings/ChangeFlightClient';

export const dynamic = 'force-dynamic';

export default async function ChangeFlightPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const user = await getSession();
  if (!user) {
    redirect(loginHref(ROUTES.flightBookingChange(id)));
  }

  return <ChangeFlightClient bookingId={id} />;
}