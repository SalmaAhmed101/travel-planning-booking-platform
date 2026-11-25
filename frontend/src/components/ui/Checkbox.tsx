import React from 'react';
import clsx from 'clsx';

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  function Checkbox({ label, id, className, ...props }, ref) {
    return (
      <label
        htmlFor={id}
        className={clsx(
          'inline-flex cursor-pointer items-center gap-2.5 text-sm text-foreground select-none',
          props.disabled && 'cursor-not-allowed opacity-60',
          className,
        )}
      >
        <input
          ref={ref}
          id={id}
          type="checkbox"
          className="h-4 w-4 rounded border-border text-primary accent-primary focus:ring-2 focus:ring-primary/30"
          {...props}
        />
        {label && <span>{label}</span>}
      </label>
    );
  },
);
