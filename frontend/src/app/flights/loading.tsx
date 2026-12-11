import { Card } from '@/components/ui/Card';
import { Loading, Skeleton } from '@/components/ui/feedback';

export default function FlightSearchLoading() {
  return (
    <Card aria-busy="true" role="status" className="space-y-3 text-muted">
      <Loading label="Loading flight search…" />
      <Skeleton lines={3} />
    </Card>
  );
}
