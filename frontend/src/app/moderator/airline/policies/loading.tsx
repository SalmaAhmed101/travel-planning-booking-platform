import React from 'react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function AirlinePoliciesLoading() {
  return (
    <div className="space-y-6">
      <Skeleton lines={2} />
      <Card>
        <Skeleton lines={5} />
      </Card>
      <Card>
        <Skeleton lines={5} />
      </Card>
    </div>
  );
}