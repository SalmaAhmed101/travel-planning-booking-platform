// Owner: M4 (Req: GEN-16)
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function HotelsLoading() {
  return (
    <div className="space-y-6">
      <Skeleton lines={2} />
      <Card>
        <Skeleton lines={5} />
      </Card>
      {[0, 1, 2].map((i) => (
        <Card key={i}>
          <Skeleton lines={4} />
        </Card>
      ))}
    </div>
  );
}
