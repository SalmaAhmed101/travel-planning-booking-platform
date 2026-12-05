import React from 'react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function ConfirmationLoading() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <Skeleton lines={4} />
      </Card>
      <Card>
        <Skeleton lines={5} />
      </Card>
    </div>
  );
}