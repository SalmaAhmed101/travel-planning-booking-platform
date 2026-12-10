// Owner: M4 (Req: GEN-16)
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function HotelDetailsLoading() {
  return (
    <div className="space-y-8">
      <Skeleton lines={2} />
      <div className="h-64 animate-pulse rounded-xl bg-surface-muted" />
      <Card>
        <Skeleton lines={5} />
      </Card>
      <Card>
        <Skeleton lines={4} />
      </Card>
    </div>
  );
}
