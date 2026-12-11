import { Card } from '@/components/ui/Card';
import { Loading, Skeleton } from '@/components/ui/feedback';

export default function ManageFlightLoading() {
  return (
    <Card role="status" aria-busy="true" className="space-y-3">
      <Loading label="Loading flight details…" />
      <Skeleton lines={4} />
    </Card>
  );
}
