import { Card } from '@/components/ui/Card';
import { Loading, Skeleton } from '@/components/ui/feedback';

export default function AirlineProfileLoading() {
  return (
    <Card role="status" aria-busy="true" className="space-y-3">
      <Loading label="Loading airline profile…" />
      <Skeleton lines={3} />
    </Card>
  );
}
