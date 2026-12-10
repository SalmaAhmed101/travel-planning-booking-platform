// Owner: M4 (Req: HTL-01, GEN-08) - admin creates a hotel profile
import type { Metadata } from 'next';
import { requireRole } from '@/lib/session';
import { HotelProfileForm } from '@/features/hotels/HotelProfileForm';

export const metadata: Metadata = {
  title: 'New hotel | Safarny',
  robots: { index: false, follow: false },
};

export default async function AdminNewHotelPage() {
  await requireRole('ADMIN');

  return (
    <div className="min-w-0 space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-foreground">New hotel</h1>
        <p className="mt-1 text-sm text-muted">
          Create the hotel profile. Assign a moderator afterwards from Admin → New moderator.
        </p>
      </header>
      <HotelProfileForm mode="create" />
    </div>
  );
}
