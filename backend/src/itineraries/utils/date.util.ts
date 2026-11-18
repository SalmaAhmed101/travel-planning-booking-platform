const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// True only for real calendar dates in YYYY-MM-DD format.
// "2026-02-31" is rejected: JS would roll it over to March 3, so the round trip differs.
export function isValidDateOnly(value: string): boolean {
  if (typeof value !== 'string' || !DATE_ONLY.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// "2026-12-01" + 2 -> "2026-12-03". UTC is used on purpose so the local timezone never matters.
export function addDays(value: string, days: number): string {
  const d = new Date(`${value}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
