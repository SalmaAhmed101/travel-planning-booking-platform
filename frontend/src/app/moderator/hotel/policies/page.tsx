import React from 'react';
import { requireRole } from '@/lib/session';
import { serverFetch } from '@/lib/server-api';
import { ErrorState } from '@/components/ui/feedback';
import { HotelPoliciesForm } from '@/features/bookings/HotelPoliciesForm';
import type { ProviderPolicyData } from '@/features/bookings/types';

export const dynamic = 'force-dynamic';

export default async function HotelPoliciesPage() {
  const user = await requireRole('HOTEL_MODERATOR');
  const hotelId = user.providerId;

  if (!hotelId) {
    return (
      <ErrorState message="Your moderator account is not linked to a hotel." />
    );
  }

  let policy: ProviderPolicyData;
  try {
    policy = await serverFetch<ProviderPolicyData>(
      `/api/hotels/${hotelId}/policies`,
    );
  } catch {
    policy = {
      providerType: 'hotel',
      providerId: hotelId,
      checkInTime: '15:00',
      checkOutTime: '11:00',
      cancellationTiers: [],
    };
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">
          Hotel Policies
        </h1>
        <p className="mt-1 text-sm text-muted">
          Configure your hotel&apos;s standard check-in/check-out times and
          tiered cancellation policy.
        </p>
      </div>

      <HotelPoliciesForm hotelId={hotelId} initialPolicy={policy} />
    </div>
  );
}