import type { BudgetSummary, CityGroup, Day, Itinerary } from './types';

/** ITN-09: consecutive days in the same city become one group. */
export function groupDays(days: Day[]): CityGroup[] {
  const sorted = [...days].sort((a, b) => a.dayNumber - b.dayNumber);
  const groups: CityGroup[] = [];
  for (const d of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.city === d.city) {
      last.days.push(d);
      last.lastDay = d.dayNumber;
    } else {
      groups.push({ key: `${d.city}-${d.dayNumber}`, city: d.city, days: [d], firstDay: d.dayNumber, lastDay: d.dayNumber });
    }
  }
  return groups;
}

/** Subtotal from the converted budget summary (display currency). */
export function groupSubtotalFromSummary(group: CityGroup, s: BudgetSummary | null): number | null {
  if (!s) return null;
  const direct = s.byGroup.find((r) => r.fromDay === group.firstDay && r.toDay === group.lastDay);
  if (direct) return direct.total;
  let total = 0;
  let matched = 0;
  for (const d of group.days) {
    const row = s.byDay.find((r) => (r.dayId && r.dayId === d.id) || (r.dayNumber != null && r.dayNumber === d.dayNumber));
    if (row) { total += row.total; matched++; }
  }
  return matched ? total : null;
}

/** Fallback (public pages): native subtotal only when every entry uses one currency. */
export function groupSubtotalNative(group: CityGroup): { amount: number; currency: string } | null {
  const entries = group.days.flatMap((d) => d.budgets);
  if (!entries.length) return null;
  const cur = entries[0].currency;
  if (entries.some((e) => e.currency !== cur)) return null;
  return { amount: entries.reduce((s, e) => s + e.amount, 0), currency: cur };
}

export function lastDayDate(it: Itinerary): string {
  const days = [...it.days].sort((a, b) => a.dayNumber - b.dayNumber);
  return days.length ? days[days.length - 1].date : it.startDate;
}

/** ISO date + n days (UTC-safe, no timezone drift). */
export function addDaysISO(iso: string, n: number): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function countryName(code: string): string {
  try {
    if (/^[A-Za-z]{2}$/.test(code)) {
      return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code;
    }
  } catch { /* fall through */ }
  return code;
}

/** "aswan" -> "Aswan", "new-york" -> "New York" (backend stores city slugs). */
export function cityLabel(c: string): string {
  return c ? c.replace(/[-_]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) : 'No city';
}
