// Owner: M1 (Req: GEN-07)
import React from 'react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function AuditLogsLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton lines={2} />
      </div>
      <Card>
        <Skeleton lines={8} />
      </Card>
    </div>
  );
}
