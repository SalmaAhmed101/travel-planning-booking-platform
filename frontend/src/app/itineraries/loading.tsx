import { Skeleton } from '@/features/itineraries/ui';
export default function Loading() {
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-8" aria-busy="true">
      <Skeleton lines={2} /><Skeleton lines={4} /><Skeleton lines={4} />
    </main>
  );
}
