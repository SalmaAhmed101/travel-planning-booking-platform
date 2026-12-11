'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/feedback';

export function FlightSearchError({ message }: { message: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Card padding="sm" role="alert" className="border-danger/30">
      <ErrorState message={message} />
      <Button
        variant="secondary"
        className="mt-3"
        loading={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        Try again
      </Button>
    </Card>
  );
}
