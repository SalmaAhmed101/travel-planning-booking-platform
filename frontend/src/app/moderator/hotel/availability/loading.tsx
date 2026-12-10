// Owner: M4 (Req: GEN-16)
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function ModeratorAvailabilityLoading() {
  return (
    <div className="space-y-6">
      <Skeleton lines={2} />
      <Card>
        <Skeleton lines={2} />
      </Card>
      <Card>
        <Skeleton lines={7} />
      </Card>
    </div>
  );
}
