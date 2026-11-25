// Day-0 stub — Owner: M7 (Req: GEN-12)
'use client';

export function CountrySelect({
  value,
  onChange,
  multiple,
}: {
  value: string | string[];
  onChange: (val: any) => void;
  multiple?: boolean;
}) {
  return (
    <select
      multiple={multiple}
      value={value}
      onChange={(e) =>
        onChange(
          multiple
            ? Array.from(e.target.selectedOptions, (o) => o.value)
            : e.target.value,
        )
      }
      className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
    >
      <option value="">Select country...</option>
    </select>
  );
}