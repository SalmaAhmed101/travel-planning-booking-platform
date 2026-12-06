import React from 'react';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/feedback';

export default function AdminAnalyticsLoading() {
  return (
    <div className="space-y-6">
      <Skeleton lines={2} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><Skeleton lines={2} /></Card>
        <Card><Skeleton lines={2} /></Card>
        <Card><Skeleton lines={2} /></Card>
        <Card><Skeleton lines={2} /></Card>
      </div>
      <Card>
        <Skeleton lines={5} />
      </Card>
    </div>
  );
}