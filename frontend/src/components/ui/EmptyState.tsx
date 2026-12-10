// Owner: M7 (Req: GEN-04). Props are frozen: { title, message?, action? }.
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
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50 px-6 py-12 text-center">
      <p className="text-lg font-semibold text-gray-900">{title}</p>
      {message && <p className="mt-2 max-w-md text-sm text-gray-600">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}