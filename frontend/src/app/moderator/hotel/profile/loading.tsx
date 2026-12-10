// Owner: M4 (Req: GEN-16)
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function ModeratorHotelProfileLoading() {
  return (
    <div className="space-y-6">
      <Skeleton lines={2} />
      <Card>
        <Skeleton lines={8} />
      </Card>
      <Card>
        <Skeleton lines={3} />
      </Card>
    </div>
  );
}
