import React from 'react';
import clsx from 'clsx';
import { BookingStatus } from '@/lib/types';

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger';

export interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}

export function Badge({
  variant = 'neutral',
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        {
          'border-border bg-surface-muted text-secondary-foreground':
            variant === 'neutral',
          'border-primary/20 bg-primary/10 text-primary':
            variant === 'primary',
          'border-success/20 bg-success/10 text-success':
            variant === 'success',
          'border-warning/25 bg-warning/10 text-warning':
            variant === 'warning',
          'border-danger/20 bg-danger/10 text-danger':
            variant === 'danger',
        },
        className,
      )}
    >
      {children}
    </span>
  );
}

const BOOKING_STATUS_CONFIG: Record<
  BookingStatus,
  { label: string; variant: BadgeVariant }
> = {
  PENDING_PAYMENT: { label: 'Pending Payment', variant: 'warning' },
  CONFIRMED: { label: 'Confirmed', variant: 'success' },
  COMPLETED: { label: 'Completed', variant: 'primary' },
  EXPIRED: { label: 'Expired', variant: 'neutral' },
  CANCELLED: { label: 'Cancelled', variant: 'danger' },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const cfg = BOOKING_STATUS_CONFIG[status] ?? {
    label: status,
    variant: 'neutral' as BadgeVariant,
  };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
