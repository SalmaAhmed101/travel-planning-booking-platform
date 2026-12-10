// Owner: M4 (Req: GEN-16)
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function ModeratorHotelDashboardLoading() {
  return (
    <div className="space-y-6">
      <Skeleton lines={2} />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i}>
            <Skeleton lines={2} />
          </Card>
        ))}
      </div>
      <Card>
        <Skeleton lines={4} />
      </Card>
    </div>
  );
}
