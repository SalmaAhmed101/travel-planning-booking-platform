// Owner: M4 (Req: GEN-16)
import React from 'react';
import { Button } from './Button';

export function Loading({ label = 'Loading...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-3 py-10 text-sm text-foreground/70"
    >
      <span
        aria-hidden="true"
        className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent"
      />
      <span>{label}</span>
    </div>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  const count = Math.max(1, Math.floor(lines));
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading content"
      className="w-full animate-pulse space-y-3"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={`h-4 rounded bg-surface-muted ${
            i === count - 1 && count > 1 ? 'w-2/3' : 'w-full'
          }`}
        />
      ))}
    </div>
  );
}

export function ErrorState({
  message = 'Something went wrong.',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-4 rounded-lg border border-danger/30 bg-surface px-6 py-10 text-center"
    >
      <p className="text-sm font-medium text-danger">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}