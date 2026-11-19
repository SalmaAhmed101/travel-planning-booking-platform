import { BadRequestException } from '@nestjs/common';
import { DateTime, IANAZone } from 'luxon';

export const FLIGHT_LOCAL_DATE_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

export function parseAirportTime(
  value: string,
  zone: string | null | undefined,
  endpoint: 'Departure' | 'Arrival',
): { utc: Date; localDate: string } {
  if (!zone || !IANAZone.isValidZone(zone)) {
    throw new BadRequestException(
      `${endpoint} airport has no valid IANA time zone`,
    );
  }

  if (!FLIGHT_LOCAL_DATE_TIME_PATTERN.test(value)) {
    throw new BadRequestException(
      `${endpoint} date-time must use YYYY-MM-DDTHH:mm:ss`,
    );
  }
  const local = DateTime.fromISO(value, { zone });
  if (!local.isValid) {
    throw new BadRequestException(`${endpoint} date-time is invalid`);
  }

  // Luxon can normalize a skipped wall time to the next valid hour.
  if (
    local.toISO({ includeOffset: false, suppressMilliseconds: true }) !== value
  ) {
    throw new BadRequestException(
      `${endpoint} date-time does not exist in the airport's time zone`,
    );
  }
  if (local.getPossibleOffsets().length > 1) {
    throw new BadRequestException(
      `${endpoint} date-time is ambiguous in the airport's time zone`,
    );
  }

  return { utc: local.toUTC().toJSDate(), localDate: local.toISODate() };
}
