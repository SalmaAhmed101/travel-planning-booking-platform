// Day-0 stub — Owner: M7 (Req: GEN-12, FLT-02)
'use client';

export function AirportSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
    >
      <option value="">Select airport...</option>
    </select>
  );
}