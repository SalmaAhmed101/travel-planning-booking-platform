// Owner: M2 (Req: ACC-15, GEN-04)
import { Skeleton } from '@/components/ui/feedback';

export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-surface-muted" />
      <Skeleton lines={10} />
    </div>
  );
}
