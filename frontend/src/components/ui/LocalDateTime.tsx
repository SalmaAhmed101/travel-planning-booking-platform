// Day-0 stub — Owner: M3 (Req: GEN-06)
import React from 'react';

export function formatLocal(utcIso: string, ianaZone: string): string {
  return `${utcIso} (${ianaZone})`;
}

export function LocalDateTime({
  utc,
  zone,
  withZone = true,
}: {
  utc: string;
  zone: string;
  withZone?: boolean;
}) {
  return <time dateTime={utc}>{withZone ? formatLocal(utc, zone) : utc}</time>;
}
