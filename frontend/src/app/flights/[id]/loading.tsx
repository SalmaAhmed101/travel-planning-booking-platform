import { Card } from '@/components/ui/Card';
import { Loading, Skeleton } from '@/components/ui/feedback';

export default function FlightDetailsLoading() {
  return (
    <Card aria-busy="true" role="status" className="mx-auto max-w-6xl space-y-4">
      <Loading label="Loading flight details…" />
      <Skeleton lines={4} />
    </Card>
  );
}
