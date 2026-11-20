import { BadRequestException } from '@nestjs/common';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// true only for real calendar dates, e.g. rejects 2026-02-31
export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

// ranges are half-open [from, to): a range ending on a day does not use that night
export function assertValidRange(from: string, to: string): void {
  if (!isValidDateOnly(from) || !isValidDateOnly(to)) {
    throw new BadRequestException('from and to must be real dates in YYYY-MM-DD format');
  }
  if (to <= from) {
    throw new BadRequestException('to must be after from');
  }
}

// 'YYYY-MM-DD' strings compare correctly as plain strings
export function rangesOverlap(
  a: { from: string; to: string },
  b: { from: string; to: string },
): boolean {
  return a.from < b.to && b.from < a.to;
}