import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { loginHref } from '@/lib/auth-redirect';
import { sget } from '@/features/itineraries/server';
import { normalizeItinerary } from '@/features/itineraries/contract';
import { EditorClient } from '@/features/itineraries/EditorClient';

// Rendering: Dynamic SSR (loads the owner's itinerary) + client components (editor)
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Edit itinerary' };

export default async function EditItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSession();
  if (!user) redirect(loginHref(`/itineraries/${id}/edit`));
  const raw = await sget<unknown>(`/itineraries/${id}`, `/itineraries/${id}/edit`);
  const itinerary = normalizeItinerary(raw);
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <EditorClient initial={itinerary} defaultCurrency={user.preferredCurrency || 'USD'} />
    </main>
  );
}
