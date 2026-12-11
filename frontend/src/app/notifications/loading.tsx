import { Skeleton } from '@/components/ui/feedback';

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="mb-6 h-8 w-48 animate-pulse rounded bg-surface-muted" />
      <Skeleton lines={6} />
    </main>
  );
}