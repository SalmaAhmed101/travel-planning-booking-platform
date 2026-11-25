// Day-0 stub — Owner: M4 (Req: GEN-16)
import React from 'react';

export function Loading({ label = 'Loading...' }: { label?: string }) {
  return <div>{label}</div>;
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return <div>Loading ({lines})...</div>;
}

export function ErrorState({
  message = 'Something went wrong.',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div>
      <p>{message}</p>
      {onRetry && <button onClick={onRetry}>Retry</button>}
    </div>
  );
}