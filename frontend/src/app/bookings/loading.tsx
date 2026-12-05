import React from 'react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function BookingsLoading() {
  return (
    <div className="space-y-4">
      <Skeleton lines={2} />
      <Card>
        <Skeleton lines={3} />
      </Card>
      <Card>
        <Skeleton lines={3} />
      </Card>
    </div>
  );
}