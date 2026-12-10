import { Skeleton } from '@/components/ui/feedback';

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="mb-4 h-8 w-2/3 animate-pulse rounded bg-surface-muted" />
      <div className="mb-8 h-4 w-1/3 animate-pulse rounded bg-surface-muted" />
      <Skeleton lines={8} />
    </main>
  );
}