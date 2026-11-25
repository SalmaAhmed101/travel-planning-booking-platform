import React from 'react';
import clsx from 'clsx';

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  function Select({ hasError, className, children, ...props }, ref) {
    return (
      <select
        ref={ref}
        className={clsx(
          'h-10 w-full rounded-lg border bg-surface px-3 text-sm text-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-65',
          hasError
            ? 'border-danger focus:border-danger focus:ring-danger/20'
            : 'border-border focus:border-primary',
          className,
        )}
        {...props}
      >
        {children}
      </select>
    );
  },
);
