// Day-0 stub — Owner: M7 (Req: GEN-12)
'use client';

export function CitySelect({
  value,
  onChange,
  country,
}: {
  value: string;
  onChange: (val: string) => void;
  country?: string;
}) {
  return (
    <select
      data-country={country}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
    >
      <option value="">Select city...</option>
    </select>
  );
}
