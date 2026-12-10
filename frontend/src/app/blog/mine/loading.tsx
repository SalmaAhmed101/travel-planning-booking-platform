import { Skeleton } from '@/components/ui/feedback';

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="mb-6 h-8 w-40 animate-pulse rounded bg-surface-muted" />
      <Skeleton lines={8} />
    </main>
  );
}