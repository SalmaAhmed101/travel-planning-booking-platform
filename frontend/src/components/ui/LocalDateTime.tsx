import React from 'react';
import { parseISO } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';

const unavailableTime = 'Time unavailable';
const localDateAndTime = 'EEE, d MMM yyyy, HH:mm';

export function formatLocal(
  utcIso: string,
  ianaZone: string,
  pattern = `${localDateAndTime} zzz`,
): string {
  // An offset is required so an input cannot be interpreted in the host's timezone.
  if (
    !ianaZone ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(utcIso)
  ) {
    return unavailableTime;
  }
  try {
    // Intl verifies that the zone is available to this runtime. Numeric offsets
    // do not identify the airport zone or its daylight-saving rules.
    if (/^[+-]/.test(ianaZone)) return unavailableTime;
    new Intl.DateTimeFormat('en', { timeZone: ianaZone });
    return formatInTimeZone(parseISO(utcIso), ianaZone, pattern);
  } catch (error) {
    if (error instanceof RangeError) return unavailableTime;
    throw error;
  }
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
  const label = formatLocal(utc, zone, withZone ? undefined : localDateAndTime);
  return label === unavailableTime ? <span>{label}</span> : <time dateTime={utc}>{label}</time>;
}
