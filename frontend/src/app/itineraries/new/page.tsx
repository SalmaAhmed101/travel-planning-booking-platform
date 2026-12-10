import type { Metadata } from 'next';
import Link from 'next/link';
import { getSession } from '@/lib/session';
import { redirect } from 'next/navigation';
import { loginHref } from '@/lib/auth-redirect';
import { Card } from '@/features/itineraries/ui';
import { ItineraryForm } from '@/features/itineraries/ItineraryForm';

// Rendering: Dynamic SSR shell + client form
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'New itinerary' };

export default async function NewItineraryPage() {
  const user = await getSession();
  if (!user) redirect(loginHref('/itineraries/new'));
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-gray-500">
        <Link href="/itineraries" className="hover:underline">My itineraries</Link> / New
      </nav>
      <h1 className="text-2xl font-bold">New itinerary</h1>
      <Card className="p-4 sm:p-6"><ItineraryForm mode="create" /></Card>
    </main>
  );
}
