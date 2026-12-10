'use client';
import { ErrorState } from '@/features/itineraries/ui';
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <ErrorState message={error.message || 'We could not load this page.'} onRetry={reset} />
    </main>
  );
}
