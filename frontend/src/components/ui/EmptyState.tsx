// Day-0 stub — Owner: M7 (Req: GEN-04)
import React from 'react';

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  return (
    <div>
      <p>{title}</p>
      {message && <p>{message}</p>}
      {action}
    </div>
  );
}
