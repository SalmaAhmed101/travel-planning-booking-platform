// Owner: M4 (Req: HTL-01, GEN-08) - Dynamic SSR
import type { Metadata } from 'next';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { HotelProfileForm } from '@/features/hotels/HotelProfileForm';
import { HotelDetails } from '@/features/hotels/details-types';

export const metadata: Metadata = {
  title: 'Hotel profile | Safarny',
  robots: { index: false, follow: false },
};

export default async function ModeratorHotelProfilePage() {
  const user = await requireRole('HOTEL_MODERATOR');
  const hotelId = user.providerId;

  if (!hotelId) {
    return (
      <Card role="status">
        <EmptyState
          title="No hotel assigned"
          message="Ask an administrator to assign a hotel to your moderator account."
        />
      </Card>
    );
  }

  let hotel: HotelDetails;
  try {
    hotel = await serverFetch<HotelDetails>(`/api/hotels/${hotelId}`, { auth: false });
  } catch {
    return <ErrorState message="We could not load your hotel profile." />;
  }

  return (
    <div className="min-w-0 space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-foreground">Hotel profile</h1>
        <p className="mt-1 text-sm text-muted">
          What guests see on your hotel page. Changes are saved when you press Save.
        </p>
      </header>
      <HotelProfileForm
        mode="edit"
        hotelId={hotel._id}
        photos={hotel.photos}
        initial={{
          name: hotel.name,
          address: hotel.address,
          country_code: hotel.country_code,
          city_id: hotel.city_id,
          description: hotel.description ?? '',
          starClass: String(hotel.starClass),
          amenities: hotel.amenities ?? [],
        }}
      />
    </div>
  );
}
