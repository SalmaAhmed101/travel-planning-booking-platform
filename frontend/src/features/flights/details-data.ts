import { cache } from 'react';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import type { FlightCabin, FlightLeg } from './search-types';

export interface DetailsCabin extends FlightCabin {
  freeBaggageCount: number;
  maxBagWeightKg: number;
}

export interface FlightDetails extends Omit<FlightLeg, 'cabins' | 'searchFare'> {
  airlineId: string;
  departureLocalDate: string;
  status: 'SCHEDULED' | 'CANCELLED' | 'DEPARTED';
  durationMinutes: number;
  cabins: DetailsCabin[];
  extraBaggagePolicy: {
    extraBagFee: number;
    maxExtraBags: number;
    currency: string;
    notes: string;
  } | null;
  cancellationPolicy: {
    tiers: { minDaysBefore: number; refundPercentage: number; description: string }[];
    notes: string;
  };
}

// Rendering and metadata share the same fresh result within this request.
export const loadFlightDetails = cache(async (id: string) => {
  try {
    const flight = await serverFetch<FlightDetails>(`/api/flights/${id}`, { auth: false });
    if (flight) return { kind: 'success' as const, flight };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 400 || error.status === 404) return { kind: 'unavailable' as const };
      if (error.status === 401) return { kind: 'unauthenticated' as const };
      if (error.status === 403) return { kind: 'forbidden' as const };
    }
  }
  return { kind: 'error' as const };
});
