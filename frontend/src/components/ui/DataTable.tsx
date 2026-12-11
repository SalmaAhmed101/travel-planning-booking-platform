import React from 'react';
import clsx from 'clsx';

export interface DataTableColumn<T> {
  key: string;
  header: React.ReactNode;
  render?: (row: T) => React.ReactNode;
  className?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey?: (row: T, index: number) => string;
  className?: string;
}

export function DataTable<T extends Record<string, unknown>>({
  columns,
  rows,
  rowKey,
  className,
}: DataTableProps<T>) {
  return (
    <div
      className={clsx(
        'w-full overflow-x-auto rounded-xl border border-border bg-surface',
        className,
      )}
    >
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted/70 text-xs font-semibold uppercase tracking-wider text-muted">
            {columns.map((col) => (
              <th key={col.key} className={clsx('px-4 py-3', col.className)}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, idx) => {
            const key = rowKey
              ? rowKey(row, idx)
              : String(row.id ?? idx);
            return (
              <tr
                key={key}
                className="transition-colors hover:bg-surface-muted/40"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={clsx('px-4 py-3 text-foreground', col.className)}
                  >
                    {col.render
                      ? col.render(row)
                      : (row[col.key] as React.ReactNode)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}