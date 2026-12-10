// Owner: M4 (Req: GEN-16)
'use client';

import { ErrorState } from '@/components/ui/feedback';

export default function HotelsError({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <ErrorState
      message="We could not load hotels. Please try again."
      onRetry={reset}
    />
  );
}
