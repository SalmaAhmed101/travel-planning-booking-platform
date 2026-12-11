import { format, parseISO } from 'date-fns';

export const DEFAULT_CURRENCY = 'EGP';

export function formatMoney(
  amount: number,
  currency: string = DEFAULT_CURRENCY,
): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDate(
  d: string | Date,
  pattern: string = 'MMM d, yyyy',
): string {
  const dateObj = typeof d === 'string' ? parseISO(d) : d;
  if (Number.isNaN(dateObj.getTime())) return String(d);
  return format(dateObj, pattern);
}

export function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs <= 0) return `${mins}m`;
  if (mins <= 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}