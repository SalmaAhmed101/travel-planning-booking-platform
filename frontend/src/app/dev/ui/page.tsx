import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { UiKitDemo } from '@/features/itineraries/UiKitDemo';

// Rendering: Static. Development-only: in a production build the route 404s (GEN-15).
export const metadata: Metadata = { title: 'UI kit (dev)', robots: { index: false } };

export default function DevUiPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-bold">Living UI kit</h1>
      <p className="text-sm text-gray-600">Every shared component in one place. Development only.</p>
      <UiKitDemo />
    </main>
  );
}