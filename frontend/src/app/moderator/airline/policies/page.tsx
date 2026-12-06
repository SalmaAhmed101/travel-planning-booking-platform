import React from 'react';
import { requireRole } from '@/lib/session';
import { serverFetch } from '@/lib/server-api';
import { ErrorState } from '@/components/ui/feedback';
import { AirlinePoliciesForm } from '@/features/bookings/AirlinePoliciesForm';
import type { ProviderPolicyData } from '@/features/bookings/types';

export const dynamic = 'force-dynamic';

export default async function AirlinePoliciesPage() {
  const user = await requireRole('AIRLINE_MODERATOR');
  const airlineId = user.providerId;

  if (!airlineId) {
    return (
      <ErrorState message="Your moderator account is not linked to an airline." />
    );
  }

  let policy: ProviderPolicyData;
  try {
    policy = await serverFetch<ProviderPolicyData>(
      `/api/airlines/${airlineId}/policies`,
    );
  } catch {
    policy = {
      providerType: 'airline',
      providerId: airlineId,
      baggagePolicy: {
        extraBagFee: 35,
        extraKgFee: 0,
        maxExtraBags: 3,
        maxExtraWeightKg: 23,
        currency: 'USD',
      },
      cancellationTiers: [],
    };
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">
          Airline Policies
        </h1>
        <p className="mt-1 text-sm text-muted">
          Manage your airline&apos;s extra-baggage rules and tiered cancellation
          refund schedule.
        </p>
      </div>

      <AirlinePoliciesForm airlineId={airlineId} initialPolicy={policy} />
    </div>
  );
}