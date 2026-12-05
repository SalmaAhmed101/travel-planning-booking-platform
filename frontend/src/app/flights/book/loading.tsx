import { Card } from '@/components/ui/Card';
import { Loading, Skeleton } from '@/components/ui/feedback';

export default function BookingLoading() {
  return (
    <Card className="space-y-3" role="status" aria-busy="true">
      <Loading label="Loading your selected flights…" />
      <Skeleton lines={4} />
    </Card>
  );
}
