// next calendar day of a 'YYYY-MM-DD' string, in UTC
export function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// every night of [from, to)
export function listNights(from: string, to: string): string[] {
  const nights: string[] = [];
  for (let night = from; night < to; night = nextDay(night)) {
    nights.push(night);
  }
  return nights;
}

// true if the ranges together cover every night of [from, to).
// Adjacent ranges (one ends where the next starts) count as one.
export function covers(
  ranges: { from: string; to: string }[],
  from: string,
  to: string,
): boolean {
  const sorted = [...ranges].sort((a, b) => (a.from < b.from ? -1 : 1));
  let reach = from;
  for (const r of sorted) {
    if (r.from <= reach && r.to > reach) reach = r.to;
    if (reach >= to) return true;
  }
  return reach >= to;
}