// Owner: M4 (Req: HTL-16, HTL-18) - client flow inside a server shell
import type { Metadata } from 'next';
import { BookingFlow } from '@/features/hotels/BookingFlow';
import { firstValue } from '@/features/hotels/search';

export const metadata: Metadata = {
  title: 'Book your stay | Safarny',
  robots: { index: false },
};

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function BookHotelPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const raw = await searchParams;

  return (
    <BookingFlow
      hotelId={id}
      checkIn={firstValue(raw.checkIn)?.trim() ?? ''}
      checkOut={firstValue(raw.checkOut)?.trim() ?? ''}
      roomIds={firstValue(raw.roomIds)?.trim() ?? ''}
      guests={firstValue(raw.guests)?.trim() ?? ''}
    />
  );
}
